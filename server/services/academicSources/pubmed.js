// PubMed client via NCBI E-utilities (esearch + efetch).
// Docs: https://www.ncbi.nlm.nih.gov/books/NBK25501/
//
// Free without registration. NCBI_API_KEY is OPTIONAL and only raises the
// request rate ceiling (3/sec -> 10/sec).
//
// Queried ONLY for genuinely human-health projects, decided by
// isHealthcareProject() in projectContextService.js, so unrelated projects pay
// no latency cost and get no mismatched medical literature (spec 87).
import { ProviderError, buildPaper, cleanTerms } from './normalize.js';

const ESEARCH = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi';
const EFETCH = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi';

const withIdentity = (params) => {
  if (process.env.NCBI_API_KEY) params.set('api_key', process.env.NCBI_API_KEY);
  if (process.env.NCBI_TOOL_EMAIL) params.set('email', process.env.NCBI_TOOL_EMAIL);
  params.set('tool', 'MentorX-Research');
  return params;
};

const decode = (text = '') => text
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

const matchAll = (source, pattern) => {
  const out = [];
  const regex = new RegExp(pattern, 'g');
  let match;
  while ((match = regex.exec(source)) !== null) out.push(match);
  return out;
};

const stripTags = (xml = '') => decode(xml.replace(/<[^>]+>/g, ' '));

const tagText = (xml, tag) => {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return match ? stripTags(match[1]) : null;
};

/** AbstractText is often split into labelled sections (BACKGROUND, METHODS...). */
const parseAbstract = (articleXml) => matchAll(articleXml, '<AbstractText[^>]*>([\\s\\S]*?)</AbstractText>')
  .map((m) => stripTags(m[1]))
  .filter(Boolean)
  .join(' ');

const parseAuthors = (articleXml) => matchAll(articleXml, '<Author[^>]*>([\\s\\S]*?)</Author>')
  .map((m) => {
    const block = m[1];
    const collective = tagText(block, 'CollectiveName');
    if (collective) return collective;
    const last = tagText(block, 'LastName');
    const initials = tagText(block, 'Initials') || tagText(block, 'ForeName');
    return [initials, last].filter(Boolean).join(' ') || null;
  })
  .filter(Boolean);

const parseYear = (articleXml) => {
  const pubDate = articleXml.match(/<PubDate>([\s\S]*?)<\/PubDate>/);
  if (!pubDate) return null;
  const year = tagText(pubDate[1], 'Year');
  if (year && /^\d{4}$/.test(year)) return Number(year);
  const medline = tagText(pubDate[1], 'MedlineDate');
  const fromMedline = medline?.match(/(\d{4})/);
  return fromMedline ? Number(fromMedline[1]) : null;
};

const articleId = (articleXml, idType) => {
  const match = articleXml.match(new RegExp(`<ArticleId IdType="${idType}">([\\s\\S]*?)</ArticleId>`));
  return match ? stripTags(match[1]) : null;
};

const meshTerms = (articleXml) => cleanTerms(
  matchAll(articleXml, '<DescriptorName[^>]*>([\\s\\S]*?)</DescriptorName>').map((m) => stripTags(m[1]))
);

const publicationTypes = (articleXml) => matchAll(articleXml, '<PublicationType[^>]*>([\\s\\S]*?)</PublicationType>')
  .map((m) => stripTags(m[1]))
  .join(' ');

/**
 * Two-step search: esearch for PMIDs, then efetch for the full records.
 * Throws ProviderError if either step cannot complete; returns [] when the
 * search ran but matched nothing.
 *
 * Open access is left unknown (null). PubMed indexes both open and paywalled
 * literature and does not report the distinction on the record, and a PMC id
 * does not by itself guarantee a freely readable full text.
 */
export async function searchPubMed(query, { limit = 10, yearFrom = null, yearTo = null, signal } = {}) {
  try {
    const term = (yearFrom || yearTo)
      ? `${query} AND (${yearFrom || 1900}:${yearTo || new Date().getFullYear()}[dp])`
      : query;

    const searchParams = withIdentity(new URLSearchParams({
      db: 'pubmed',
      term,
      retmax: String(Math.min(Math.max(limit, 1), 20)),
      retmode: 'json',
      sort: 'relevance'
    }));

    const searchResponse = await fetch(`${ESEARCH}?${searchParams.toString()}`, { signal });
    if (!searchResponse.ok) throw new ProviderError('PubMed', `esearch HTTP ${searchResponse.status}`);
    const ids = (await searchResponse.json())?.esearchresult?.idlist;
    if (!Array.isArray(ids) || !ids.length) return [];

    const fetchParams = withIdentity(new URLSearchParams({
      db: 'pubmed',
      id: ids.join(','),
      retmode: 'xml'
    }));
    const fetchResponse = await fetch(`${EFETCH}?${fetchParams.toString()}`, { signal });
    if (!fetchResponse.ok) throw new ProviderError('PubMed', `efetch HTTP ${fetchResponse.status}`);

    const xml = await fetchResponse.text();
    const articles = matchAll(xml, '<PubmedArticle>([\\s\\S]*?)</PubmedArticle>').map((m) => m[1]);

    return articles.map((articleXml) => {
      const pmid = tagText(articleXml, 'PMID');
      const doi = articleId(articleXml, 'doi');
      const types = publicationTypes(articleXml);
      const researchType = /review/i.test(types)
        ? (/systematic/i.test(types) ? 'review' : 'review')
        : 'journal';
      return buildPaper({
        source: 'PubMed',
        providerKey: 'pubmed',
        providerId: pmid,
        title: tagText(articleXml, 'ArticleTitle'),
        authors: parseAuthors(articleXml),
        publicationYear: parseYear(articleXml),
        journal: tagText(articleXml, 'Title'),
        conference: null,
        abstract: parseAbstract(articleXml),
        doi,
        externalIds: { pubmedId: pmid, pmcId: articleId(articleXml, 'pmc') },
        paperUrl: pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : null,
        // PubMed does not host PDFs and PMC availability varies per record, so
        // no PDF URL is guessed here.
        pdfUrl: null,
        openAccessReported: undefined, // Unknown -> null, not false.
        citationCount: undefined, // Not provided by E-utilities -> null.
        keywords: meshTerms(articleXml),
        researchType
      });
    }).filter(Boolean);
  } catch (error) {
    // Re-raised as a ProviderError so the orchestrator can mark this source
    // as failed rather than mistaking an outage for "no matches". The
    // orchestrator absorbs it, so one provider going down never fails the
    // whole search.
    if (error instanceof ProviderError) throw error;
    if (error.name === 'AbortError') throw new ProviderError('PubMed', 'timed out');
    throw new ProviderError('PubMed', error.message);
  }
}
