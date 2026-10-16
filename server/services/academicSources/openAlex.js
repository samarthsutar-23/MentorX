// OpenAlex Works API client.
// Docs: https://docs.openalex.org/api-entities/works
//
// Free and open. No API key exists or is required. OPENALEX_CONTACT_EMAIL is
// OPTIONAL and only joins the faster "polite pool".
import { ProviderError, buildPaper, classifyResearchType, cleanTerms } from './normalize.js';

const ENDPOINT = 'https://api.openalex.org/works';
const SELECT = [
  'id', 'doi', 'title', 'display_name', 'publication_year', 'authorships',
  'primary_location', 'type', 'abstract_inverted_index', 'cited_by_count',
  'concepts', 'keywords', 'open_access', 'best_oa_location'
].join(',');

/**
 * OpenAlex ships abstracts as an inverted index (word -> [positions]) rather
 * than plain text, so the original word order has to be rebuilt.
 */
const reconstructAbstract = (invertedIndex) => {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const slots = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const position of positions) {
      if (Number.isInteger(position) && position >= 0) slots[position] = word;
    }
  }
  return slots.filter(Boolean).join(' ');
};

const authorNames = (authorships) => (Array.isArray(authorships)
  ? authorships.map((entry) => entry?.author?.display_name)
  : []);

/** OpenAlex ids are full URLs; the trailing segment is the short id. */
const shortId = (id) => (typeof id === 'string' ? id.split('/').filter(Boolean).pop() : null);

const subjectTerms = (item) => {
  const concepts = Array.isArray(item.concepts)
    ? item.concepts.filter((c) => (c?.score || 0) > 0.3).map((c) => c.display_name)
    : [];
  const keywords = Array.isArray(item.keywords)
    ? item.keywords.map((k) => (typeof k === 'string' ? k : k?.display_name || k?.keyword))
    : [];
  return cleanTerms([...keywords, ...concepts]);
};

/**
 * Search OpenAlex.
 *
 * Throws ProviderError if the source cannot be queried; returns [] when the
 * query ran but matched nothing. The orchestrator absorbs the throw and
 * continues with the other providers (spec 85).
 */
export async function searchOpenAlex(query, { limit = 10, yearFrom = null, yearTo = null, signal } = {}) {
  try {
    const params = new URLSearchParams({
      search: query,
      per_page: String(Math.min(Math.max(limit, 1), 25)),
      select: SELECT
    });

    // OpenAlex filters by year server-side, which returns better candidates
    // than fetching broadly and discarding afterwards.
    const filters = [];
    if (yearFrom) filters.push(`from_publication_date:${yearFrom}-01-01`);
    if (yearTo) filters.push(`to_publication_date:${yearTo}-12-31`);
    if (filters.length) params.set('filter', filters.join(','));
    if (process.env.OPENALEX_CONTACT_EMAIL) params.set('mailto', process.env.OPENALEX_CONTACT_EMAIL);

    const response = await fetch(`${ENDPOINT}?${params.toString()}`, {
      signal,
      headers: { 'User-Agent': `MentorX-Research/1.0 (${process.env.OPENALEX_CONTACT_EMAIL || 'contact-not-configured'})` }
    });
    if (!response.ok) throw new ProviderError('OpenAlex', `HTTP ${response.status}`);

    const data = await response.json();
    const items = Array.isArray(data?.results) ? data.results : [];

    return items.map((item) => {
      const venue = item.primary_location?.source;
      const researchType = classifyResearchType(item.type, venue?.type, item.title || item.display_name);
      const isVenueJournal = researchType === 'journal' || researchType === 'review' || researchType === 'survey';
      return buildPaper({
        source: 'OpenAlex',
        providerKey: 'openalex',
        providerId: shortId(item.id),
        title: item.title || item.display_name,
        authors: authorNames(item.authorships),
        publicationYear: item.publication_year,
        journal: isVenueJournal ? venue?.display_name : null,
        conference: researchType === 'conference' ? venue?.display_name : null,
        abstract: reconstructAbstract(item.abstract_inverted_index),
        doi: item.doi,
        externalIds: { openAlexId: shortId(item.id) },
        paperUrl: item.primary_location?.landing_page_url,
        pdfUrl: item.best_oa_location?.pdf_url,
        // OpenAlex reports OA status explicitly, so this is a real boolean.
        openAccessReported: typeof item.open_access?.is_oa === 'boolean' ? item.open_access.is_oa : undefined,
        citationCount: item.cited_by_count,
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
    if (error.name === 'AbortError') throw new ProviderError('OpenAlex', 'timed out');
    throw new ProviderError('OpenAlex', error.message);
  }
}
