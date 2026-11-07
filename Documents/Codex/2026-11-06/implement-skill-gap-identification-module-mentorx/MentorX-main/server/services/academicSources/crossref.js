// Crossref Works API client.
// Docs: https://api.crossref.org/swagger-ui/index.html
//
// Free, no key. CROSSREF_CONTACT_EMAIL is OPTIONAL and joins the polite pool.
import { ProviderError, buildPaper, classifyResearchType, cleanTerms } from './normalize.js';

const ENDPOINT = 'https://api.crossref.org/works';
const SELECT = [
  'DOI', 'title', 'author', 'published-print', 'published-online', 'issued',
  'container-title', 'event', 'type', 'abstract', 'URL',
  'is-referenced-by-count', 'subject', 'link'
].join(',');

const authorNames = (authors) => (Array.isArray(authors)
  ? authors.map((a) => (a?.name || [a?.given, a?.family].filter(Boolean).join(' ')))
  : []);

const extractYear = (item) => {
  for (const key of ['published-print', 'published-online', 'issued']) {
    const parts = item?.[key]?.['date-parts'];
    if (Array.isArray(parts) && Array.isArray(parts[0]) && parts[0][0]) return parts[0][0];
  }
  return null;
};

// Crossref abstracts, when present at all, are JATS XML fragments.
const stripJats = (abstract) => (abstract
  ? abstract.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  : '');

const pdfLink = (item) => (Array.isArray(item.link)
  ? item.link.find((l) => l?.['content-type'] === 'application/pdf')?.URL || null
  : null);

/**
 * Search Crossref.
 *
 * Throws ProviderError if the source cannot be queried; returns [] when the
 * query ran but matched nothing.
 *
 * Note on open access: Crossref metadata does not reliably state OA status, so
 * openAccessReported is left undefined and resolves to null (unknown) rather
 * than false. Reporting false here would wrongly hide papers from an
 * "open access only" filter.
 */
export async function searchCrossref(query, { limit = 10, yearFrom = null, yearTo = null, signal } = {}) {
  try {
    const params = new URLSearchParams({
      'query.bibliographic': query,
      rows: String(Math.min(Math.max(limit, 1), 20)),
      select: SELECT
    });
    // Crossref supports server-side date filtering.
    const filters = [];
    if (yearFrom) filters.push(`from-pub-date:${yearFrom}-01-01`);
    if (yearTo) filters.push(`until-pub-date:${yearTo}-12-31`);
    if (filters.length) params.set('filter', filters.join(','));
    if (process.env.CROSSREF_CONTACT_EMAIL) params.set('mailto', process.env.CROSSREF_CONTACT_EMAIL);

    const response = await fetch(`${ENDPOINT}?${params.toString()}`, {
      signal,
      headers: { 'User-Agent': `MentorX-Research/1.0 (${process.env.CROSSREF_CONTACT_EMAIL || 'contact-not-configured'})` }
    });
    if (!response.ok) throw new ProviderError('Crossref', `HTTP ${response.status}`);

    const data = await response.json();
    const items = Array.isArray(data?.message?.items) ? data.message.items : [];

    return items.map((item) => {
      const containerTitle = Array.isArray(item['container-title']) ? item['container-title'][0] : null;
      const eventName = item.event?.name || null;
      const researchType = classifyResearchType(item.type, containerTitle, eventName);
      return buildPaper({
        source: 'Crossref',
        providerKey: 'crossref',
        providerId: item.DOI,
        title: Array.isArray(item.title) ? item.title[0] : item.title,
        authors: authorNames(item.author),
        publicationYear: extractYear(item),
        journal: researchType === 'conference' ? null : containerTitle,
        conference: researchType === 'conference' ? (eventName || containerTitle) : null,
        abstract: stripJats(item.abstract),
        doi: item.DOI,
        externalIds: {},
        paperUrl: item.URL,
        pdfUrl: pdfLink(item),
        openAccessReported: undefined, // Crossref does not report OA status -> null.
        citationCount: item['is-referenced-by-count'],
        keywords: cleanTerms(item.subject),
        researchType
      });
    }).filter(Boolean);
  } catch (error) {
    // Re-raised as a ProviderError so the orchestrator can mark this source
    // as failed rather than mistaking an outage for "no matches". The
    // orchestrator absorbs it, so one provider going down never fails the
    // whole search.
    if (error instanceof ProviderError) throw error;
    if (error.name === 'AbortError') throw new ProviderError('Crossref', 'timed out');
    throw new ProviderError('Crossref', error.message);
  }
}
