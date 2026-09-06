// Crossref Works API client.
// Docs: https://api.crossref.org/swagger-ui/index.html
// No API key required. Crossref asks polite-pool users to identify themselves
// with a contact email via CROSSREF_CONTACT_EMAIL for better rate limits.
const ENDPOINT = 'https://api.crossref.org/works';
const SELECT = ['DOI', 'title', 'author', 'published-print', 'published-online', 'container-title', 'type', 'abstract', 'URL', 'is-referenced-by-count', 'subject', 'link'].join(',');

const asAuthorNames = (authors) => Array.isArray(authors)
  ? authors.map((a) => [a?.given, a?.family].filter(Boolean).join(' ')).filter(Boolean)
  : [];

const extractYear = (item) => {
  const dateParts = item?.['published-print']?.['date-parts'] || item?.['published-online']?.['date-parts'];
  return Array.isArray(dateParts) && Array.isArray(dateParts[0]) ? dateParts[0][0] || null : null;
};

const mapPublicationType = (type) => {
  if (!type) return 'other';
  const value = String(type).toLowerCase();
  if (value.includes('journal-article')) return 'journal';
  if (value.includes('proceedings')) return 'conference';
  if (value.includes('review')) return 'review';
  return 'other';
};

// Crossref abstracts, when present, are wrapped in JATS XML tags.
const stripJatsTags = (abstract) => (abstract ? abstract.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '');

/**
 * Search Crossref for a query string. Fails soft: returns [] on any error.
 */
export async function searchCrossref(query, { limit = 10 } = {}) {
  try {
    const params = new URLSearchParams({
      'query.bibliographic': query,
      rows: String(Math.min(limit, 20)),
      select: SELECT
    });
    if (process.env.CROSSREF_CONTACT_EMAIL) params.set('mailto', process.env.CROSSREF_CONTACT_EMAIL);

    const response = await fetch(`${ENDPOINT}?${params.toString()}`, {
      headers: { 'User-Agent': `MentorX-ResearchAssistant/1.0 (${process.env.CROSSREF_CONTACT_EMAIL || 'no-contact-configured'})` }
    });
    if (!response.ok) {
      console.warn(`[crossref] request failed with status ${response.status} for query "${query}"`);
      return [];
    }
    const data = await response.json();
    const items = Array.isArray(data?.message?.items) ? data.message.items : [];

    return items
      .filter((item) => Array.isArray(item.title) && item.title[0])
      .map((item) => ({
        source: 'Crossref',
        title: item.title[0],
        authors: asAuthorNames(item.author),
        year: extractYear(item),
        journal: item.type === 'journal-article' ? (item['container-title']?.[0] || null) : null,
        conference: item.type?.includes('proceedings') ? (item['container-title']?.[0] || null) : null,
        abstract: stripJatsTags(item.abstract),
        doi: item.DOI || null,
        externalIds: { semanticScholarId: null, arxivId: null, doi: item.DOI || null },
        paperUrl: item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : null),
        pdfUrl: Array.isArray(item.link) ? (item.link.find((l) => l['content-type'] === 'application/pdf')?.URL || null) : null,
        isOpenAccess: false, // Crossref metadata does not reliably indicate OA status.
        citationCount: typeof item['is-referenced-by-count'] === 'number' ? item['is-referenced-by-count'] : null,
        fieldsOfStudy: Array.isArray(item.subject) ? item.subject : [],
        researchType: mapPublicationType(item.type)
      }));
  } catch (error) {
    console.warn(`[crossref] search failed for query "${query}":`, error.message);
    return [];
  }
}
