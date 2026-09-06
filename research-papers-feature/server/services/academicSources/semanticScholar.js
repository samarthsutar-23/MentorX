// Semantic Scholar Graph API client.
// Docs: https://api.semanticscholar.org/api-docs/graph
// No API key is required for low-volume use; SEMANTIC_SCHOLAR_API_KEY is optional
// and, if present, raises the rate limit.
const ENDPOINT = 'https://api.semanticscholar.org/graph/v1/paper/search';
const FIELDS = [
  'title', 'abstract', 'authors', 'year', 'venue', 'publicationTypes',
  'externalIds', 'openAccessPdf', 'citationCount', 'fieldsOfStudy', 'url'
].join(',');

const asAuthorNames = (authors) => Array.isArray(authors) ? authors.map((a) => a?.name).filter(Boolean) : [];

const mapPublicationType = (types) => {
  if (!Array.isArray(types) || !types.length) return 'other';
  const lower = types.map((t) => String(t).toLowerCase());
  if (lower.some((t) => t.includes('review'))) return 'review';
  if (lower.some((t) => t.includes('conference'))) return 'conference';
  if (lower.some((t) => t.includes('journal'))) return 'journal';
  return 'other';
};

/**
 * Search Semantic Scholar for a query string.
 * Fails soft: on any error (network, rate limit, bad response) it logs a
 * warning and returns an empty array so the aggregate search can continue
 * with whatever other sources succeeded.
 */
export async function searchSemanticScholar(query, { limit = 10 } = {}) {
  try {
    const url = `${ENDPOINT}?query=${encodeURIComponent(query)}&limit=${Math.min(limit, 20)}&fields=${FIELDS}`;
    const headers = {};
    if (process.env.SEMANTIC_SCHOLAR_API_KEY) headers['x-api-key'] = process.env.SEMANTIC_SCHOLAR_API_KEY;

    const response = await fetch(url, { headers });
    if (!response.ok) {
      console.warn(`[semanticScholar] request failed with status ${response.status} for query "${query}"`);
      return [];
    }
    const data = await response.json();
    const items = Array.isArray(data?.data) ? data.data : [];

    return items
      .filter((item) => item?.title)
      .map((item) => ({
        source: 'Semantic Scholar',
        title: item.title,
        authors: asAuthorNames(item.authors),
        year: item.year || null,
        journal: item.venue || null,
        conference: null,
        abstract: item.abstract || '',
        doi: item.externalIds?.DOI || null,
        externalIds: {
          semanticScholarId: item.paperId || null,
          arxivId: item.externalIds?.ArXiv || null,
          doi: item.externalIds?.DOI || null
        },
        paperUrl: item.url || (item.paperId ? `https://www.semanticscholar.org/paper/${item.paperId}` : null),
        pdfUrl: item.openAccessPdf?.url || null,
        isOpenAccess: Boolean(item.openAccessPdf?.url),
        citationCount: typeof item.citationCount === 'number' ? item.citationCount : null,
        fieldsOfStudy: Array.isArray(item.fieldsOfStudy) ? item.fieldsOfStudy : [],
        researchType: mapPublicationType(item.publicationTypes)
      }));
  } catch (error) {
    console.warn(`[semanticScholar] search failed for query "${query}":`, error.message);
    return [];
  }
}
