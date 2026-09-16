// Semantic Scholar Graph API client.
// Docs: https://api.semanticscholar.org/api-docs/graph
//
// Works without registration. SEMANTIC_SCHOLAR_API_KEY is OPTIONAL and only
// raises the rate limit.
import { ProviderError, buildPaper, classifyResearchType, cleanTerms } from './normalize.js';

const ENDPOINT = 'https://api.semanticscholar.org/graph/v1/paper/search';
const FIELDS = [
  'paperId', 'title', 'abstract', 'authors', 'year', 'venue', 'publicationVenue',
  'publicationTypes', 'externalIds', 'openAccessPdf', 'isOpenAccess',
  'citationCount', 'fieldsOfStudy', 's2FieldsOfStudy', 'url'
].join(',');

const authorNames = (authors) => (Array.isArray(authors) ? authors.map((a) => a?.name) : []);

const subjectTerms = (item) => {
  const primary = Array.isArray(item.fieldsOfStudy) ? item.fieldsOfStudy : [];
  const secondary = Array.isArray(item.s2FieldsOfStudy)
    ? item.s2FieldsOfStudy.map((f) => (typeof f === 'string' ? f : f?.category))
    : [];
  return cleanTerms([...primary, ...secondary]);
};

/**
 * Search Semantic Scholar.
 *
 * Throws ProviderError if the source cannot be queried; returns [] when the
 * query ran but matched nothing.
 *
 * Year filtering is applied downstream rather than sent as a query parameter,
 * because constraining a relevance-sorted search here tends to drop strong
 * matches instead of re-ranking within the range.
 */
export async function searchSemanticScholar(query, { limit = 10, signal } = {}) {
  try {
    const params = new URLSearchParams({
      query,
      limit: String(Math.min(Math.max(limit, 1), 20)),
      fields: FIELDS
    });
    const headers = {};
    if (process.env.SEMANTIC_SCHOLAR_API_KEY) headers['x-api-key'] = process.env.SEMANTIC_SCHOLAR_API_KEY;

    const response = await fetch(`${ENDPOINT}?${params.toString()}`, { headers, signal });
    if (!response.ok) throw new ProviderError('Semantic Scholar', `HTTP ${response.status}`);

    const data = await response.json();
    const items = Array.isArray(data?.data) ? data.data : [];

    return items.map((item) => {
      const venueName = item.publicationVenue?.name || item.venue || null;
      const researchType = classifyResearchType(
        Array.isArray(item.publicationTypes) ? item.publicationTypes.join(' ') : '',
        item.publicationVenue?.type,
        item.title
      );
      const isVenueJournal = researchType === 'journal' || researchType === 'review' || researchType === 'survey';
      return buildPaper({
        source: 'Semantic Scholar',
        providerKey: 'semanticscholar',
        providerId: item.paperId,
        title: item.title,
        authors: authorNames(item.authors),
        publicationYear: item.year,
        journal: isVenueJournal ? venueName : null,
        conference: researchType === 'conference' ? venueName : null,
        abstract: item.abstract,
        doi: item.externalIds?.DOI,
        externalIds: {
          semanticScholarId: item.paperId || null,
          arxivId: item.externalIds?.ArXiv || null,
          pubmedId: item.externalIds?.PubMed || null,
          corpusId: item.externalIds?.CorpusId ? String(item.externalIds.CorpusId) : null
        },
        paperUrl: item.url,
        pdfUrl: item.openAccessPdf?.url,
        // Semantic Scholar reports isOpenAccess explicitly on most records.
        openAccessReported: typeof item.isOpenAccess === 'boolean' ? item.isOpenAccess : undefined,
        citationCount: item.citationCount,
        keywords: subjectTerms(item),
        researchType
      });
    }).filter(Boolean);
  } catch (error) {
    // Re-raised as a ProviderError so the orchestrator can mark this source
    // as failed rather than mistaking an outage for "no matches". The
    // orchestrator absorbs it, so one provider going down never fails the
    // whole search.
    if (error instanceof ProviderError) throw error;
    if (error.name === 'AbortError') throw new ProviderError('Semantic Scholar', 'timed out');
    throw new ProviderError('Semantic Scholar', error.message);
  }
}
