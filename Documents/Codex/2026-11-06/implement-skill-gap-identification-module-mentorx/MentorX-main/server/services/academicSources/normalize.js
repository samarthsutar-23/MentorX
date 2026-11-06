// ---------------------------------------------------------------------------
// normalize.js
//
// Shared helpers every provider client uses so all five emit exactly one
// paper shape. Keeping this in one place is what prevents the "two names for
// the same field" problem (spec §36).
//
// THE NORMALIZED PAPER SHAPE
//   {
//     externalId,        // primary provider id, e.g. "openalex:W123"
//     externalIds: {},   // every id known, for cross-provider dedup
//     title,
//     authors: [],
//     publicationYear,   // number | null   (never `year`)
//     journal,           // string | null
//     conference,        // string | null
//     abstract,          // string ("" when the provider returned none)
//     doi,               // string | null (bare DOI, no https://doi.org prefix)
//     source,            // provider label
//     paperUrl,          // validated http(s) URL | null
//     pdfUrl,            // validated http(s) URL | null
//     citationCount,     // number | null  (null = unknown, not zero)
//     keywords: [],      // provider subjects / concepts / MeSH terms
//     researchType,      // one of RESEARCH_TYPES
//     openAccess         // true | false | null  (null = unknown, NOT false)
//   }
// ---------------------------------------------------------------------------

/**
 * Raised by a provider client when the source could not be queried at all —
 * an HTTP error, a network failure, or a timeout.
 *
 * This is deliberately distinct from "the query ran and matched nothing".
 * Clients throw it; the orchestrator in index.js catches it, records the
 * provider as failed, and continues with the other sources. Fail-soft
 * behaviour therefore lives in one place rather than in every client, and the
 * provider status reported back to the user stays accurate.
 */
export class ProviderError extends Error {
  constructor(provider, reason) {
    super(`${provider}: ${reason}`);
    this.name = 'ProviderError';
    this.provider = provider;
  }
}

/**
 * Research type vocabulary (spec §39). Never guessed — a provider must supply
 * metadata that actually implies the type, otherwise it stays 'other'.
 */
export const RESEARCH_TYPES = ['journal', 'conference', 'preprint', 'review', 'survey', 'dataset', 'other'];

// These limits mirror the persisted ResearchPaper schema. Provider payloads are
// untrusted, so bounds are applied here before a recommendation can be saved.
export const MAX_TITLE_LENGTH = 500;
export const MAX_ABSTRACT_LENGTH = 6000;
export const MAX_AUTHOR_LENGTH = 120;
export const MAX_VENUE_LENGTH = 300;
export const MAX_DOI_LENGTH = 255;
export const MAX_URL_LENGTH = 2048;
export const MAX_EXTERNAL_ID_LENGTH = 255;

const cleanString = (value, maxLength) => {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
};

/** Types a user can filter by, plus the wildcard. */
export const FILTERABLE_RESEARCH_TYPES = [...RESEARCH_TYPES, 'any'];

/**
 * Classifies a paper from whatever free-text type/venue hints a provider gives.
 * Order matters: the more specific labels are tested before the generic ones,
 * so a "review of conference proceedings" is a review rather than a conference
 * paper.
 */
export const classifyResearchType = (...hints) => {
  const text = hints.filter(Boolean).join(' ').toLowerCase();
  if (!text) return 'other';
  if (text.includes('survey')) return 'survey';
  if (text.includes('review')) return 'review';
  if (text.includes('dataset') || text.includes('data paper')) return 'dataset';
  if (text.includes('preprint') || text.includes('repository') || text.includes('submitted version')) return 'preprint';
  if (text.includes('proceedings') || text.includes('conference')) return 'conference';
  if (text.includes('journal') || text.includes('journal-article') || text.includes('article')) return 'journal';
  return 'other';
};

/**
 * Validates a provider-supplied URL (spec §71).
 *
 * Returns the URL only when it parses and uses http/https. Anything malformed,
 * relative, or using another scheme (ftp:, javascript:, data:) is dropped
 * rather than stored, because these values are rendered as links and opened in
 * a new tab. No URL is ever constructed from guesswork — a dropped URL simply
 * becomes null and the UI hides that action.
 */
export const safeUrl = (value) => {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
};

/** Strips any resolver prefix so DOIs from different providers compare equal. */
export const normalizeDoi = (value) => {
  if (!value || typeof value !== 'string') return null;
  const bare = value.trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:/i, '')
    .trim();
  return bare && bare.length <= MAX_DOI_LENGTH && bare.toLowerCase().startsWith('10.') ? bare : null;
};

/** Builds a canonical DOI link, but only from a DOI we actually have. */
export const doiUrl = (doi) => (doi ? safeUrl(`https://doi.org/${doi}`) : null);

/**
 * Tri-state open access (spec §36, §52).
 *
 * The distinction that matters: a provider saying "not open access" is
 * different from a provider that does not report open-access status at all.
 * Crossref and PubMed fall in the second group, so they must yield null, not
 * false — otherwise an "Open access only" filter would silently discard papers
 * that may well be open.
 */
export const resolveOpenAccess = ({ reported, pdfUrl, alwaysOpen = false }) => {
  if (alwaysOpen) return true;
  if (typeof reported === 'boolean') return reported;
  if (pdfUrl) return true; // A usable OA PDF link is positive evidence.
  return null; // Unknown.
};

/** Trims, de-duplicates and caps a list of free-text terms. */
export const cleanTerms = (values, max = 8, maxLength = 80) => {
  if (!Array.isArray(values)) return [];
  const cleaned = values
    .filter((item) => typeof item === 'string')
    .map((item) => item.replace(/\s+/g, ' ').trim())
    .filter((item) => item.length > 1 && item.length <= maxLength);
  return [...new Set(cleaned)].slice(0, max);
};

/** Cleans an author-name list. */
export const cleanAuthors = (values, max = 25) => cleanTerms(values, max, MAX_AUTHOR_LENGTH);

const cleanExternalIds = (value) => {
  if (!value || Array.isArray(value) || typeof value !== 'object') return {};
  return Object.fromEntries(Object.entries(value)
    .filter(([key, id]) => typeof key === 'string' && key.length <= 50 && typeof id === 'string')
    .map(([key, id]) => [key, cleanString(id, MAX_EXTERNAL_ID_LENGTH)])
    .filter(([, id]) => id));
};

/** A four-digit year, or null. Never a guess. */
export const cleanYear = (value) => {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1500 && year <= new Date().getFullYear() + 2 ? year : null;
};

/** A non-negative integer citation count, or null when the provider omits it. */
export const cleanCitationCount = (value) => {
  const count = Number(value);
  return Number.isInteger(count) && count >= 0 ? count : null;
};

/** Collapses whitespace in an abstract; returns "" when there is none. */
export const cleanAbstract = (value) => {
  if (typeof value !== 'string') return '';
  const collapsed = value.replace(/\s+/g, ' ').trim();
  return collapsed.length <= MAX_ABSTRACT_LENGTH
    ? collapsed
    : `${collapsed.slice(0, MAX_ABSTRACT_LENGTH - 3)}...`;
};

/**
 * Final assembly step. Every provider client returns its records through this
 * so no field can drift in name or type. Records without a title are dropped,
 * since a paper with no title is unusable and cannot be de-duplicated.
 */
export const buildPaper = ({
  source, providerKey, providerId, title, authors, publicationYear, journal, conference,
  abstract, doi, externalIds = {}, paperUrl, pdfUrl, openAccessReported, alwaysOpen = false,
  citationCount, keywords, researchType
}) => {
  const cleanTitle = cleanString(title, MAX_TITLE_LENGTH);
  if (!cleanTitle) return null;

  const cleanedDoi = normalizeDoi(doi);
  const safePdf = safeUrl(pdfUrl);
  const ids = { ...cleanExternalIds(externalIds), ...(cleanedDoi && { doi: cleanedDoi }) };
  const cleanProviderId = typeof providerId === 'string' || typeof providerId === 'number'
    ? cleanString(String(providerId), MAX_EXTERNAL_ID_LENGTH - 32) : '';
  const cleanProviderKey = cleanString(providerKey, 30);

  return {
    externalId: cleanProviderId && cleanProviderKey ? `${cleanProviderKey}:${cleanProviderId}` : (cleanedDoi ? `doi:${cleanedDoi}` : null),
    externalIds: ids,
    title: cleanTitle,
    authors: cleanAuthors(authors),
    publicationYear: cleanYear(publicationYear),
    journal: cleanString(journal, MAX_VENUE_LENGTH) || null,
    conference: cleanString(conference, MAX_VENUE_LENGTH) || null,
    abstract: cleanAbstract(abstract),
    doi: cleanedDoi,
    source: cleanString(source, 100),
    // Fall back to the DOI resolver only when the provider gave no landing page.
    paperUrl: safeUrl(paperUrl) || doiUrl(cleanedDoi),
    pdfUrl: safePdf,
    citationCount: cleanCitationCount(citationCount),
    keywords: cleanTerms(keywords),
    researchType: RESEARCH_TYPES.includes(researchType) ? researchType : 'other',
    openAccess: resolveOpenAccess({ reported: openAccessReported, pdfUrl: safePdf, alwaysOpen })
  };
};
