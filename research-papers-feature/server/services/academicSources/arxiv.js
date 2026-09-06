// arXiv API client.
// Docs: https://info.arxiv.org/help/api/user-manual.html
// No API key required. Response is an Atom XML feed, so we parse it with a
// small, dependency-free extractor rather than pulling in a full XML library.
const ENDPOINT = 'http://export.arxiv.org/api/query';

const decodeEntities = (text = '') => text
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'")
  .replace(/\s+/g, ' ')
  .trim();

const matchAll = (source, regex) => {
  const results = [];
  let match;
  const globalRegex = new RegExp(regex, 'g');
  while ((match = globalRegex.exec(source)) !== null) results.push(match);
  return results;
};

const tagContent = (entryXml, tag) => {
  const match = entryXml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return match ? decodeEntities(match[1]) : null;
};

const parseEntries = (xml) => matchAll(xml, /<entry>([\s\S]*?)<\/entry>/).map((match) => match[1]);

const parseAuthors = (entryXml) => matchAll(entryXml, /<author>([\s\S]*?)<\/author>/)
  .map((match) => tagContent(match[1], 'name'))
  .filter(Boolean);

const parsePdfUrl = (entryXml) => {
  const links = matchAll(entryXml, /<link[^>]*\/?>/);
  for (const linkMatch of links) {
    const tag = linkMatch[0];
    if (/title="pdf"/.test(tag) || /type="application\/pdf"/.test(tag)) {
      const hrefMatch = tag.match(/href="([^"]+)"/);
      if (hrefMatch) return hrefMatch[1];
    }
  }
  return null;
};

const parseAbsUrl = (entryXml) => {
  const idMatch = tagContent(entryXml, 'id');
  return idMatch || null;
};

const parseArxivId = (absUrl) => {
  if (!absUrl) return null;
  const match = absUrl.match(/abs\/([^v/]+)/);
  return match ? match[1] : null;
};

const parseYear = (publishedDate) => {
  if (!publishedDate) return null;
  const match = publishedDate.match(/^(\d{4})/);
  return match ? Number(match[1]) : null;
};

const parseCategories = (entryXml) => matchAll(entryXml, /<category[^>]*\/?>/)
  .map((match) => match[0].match(/term="([^"]+)"/)?.[1])
  .filter(Boolean);

/**
 * Search arXiv for a query string. Fails soft: returns [] on any error.
 * arXiv results are always preprints and always open access (full PDF hosted
 * by arXiv itself), which is reflected directly in the normalized output.
 */
export async function searchArxiv(query, { limit = 10 } = {}) {
  try {
    const params = new URLSearchParams({
      search_query: `all:${query}`,
      start: '0',
      max_results: String(Math.min(limit, 20)),
      sortBy: 'relevance',
      sortOrder: 'descending'
    });
    const response = await fetch(`${ENDPOINT}?${params.toString()}`);
    if (!response.ok) {
      console.warn(`[arxiv] request failed with status ${response.status} for query "${query}"`);
      return [];
    }
    const xml = await response.text();
    const entries = parseEntries(xml);

    return entries.map((entryXml) => {
      const absUrl = parseAbsUrl(entryXml);
      const arxivId = parseArxivId(absUrl);
      return {
        source: 'arXiv',
        title: tagContent(entryXml, 'title'),
        authors: parseAuthors(entryXml),
        year: parseYear(tagContent(entryXml, 'published')),
        journal: null,
        conference: null,
        abstract: tagContent(entryXml, 'summary') || '',
        doi: tagContent(entryXml, 'arxiv:doi') || null,
        externalIds: { semanticScholarId: null, arxivId, doi: tagContent(entryXml, 'arxiv:doi') || null },
        paperUrl: absUrl,
        pdfUrl: parsePdfUrl(entryXml) || (arxivId ? `https://arxiv.org/pdf/${arxivId}` : null),
        isOpenAccess: true,
        citationCount: null,
        fieldsOfStudy: parseCategories(entryXml),
        researchType: 'preprint'
      };
    }).filter((paper) => paper.title);
  } catch (error) {
    console.warn(`[arxiv] search failed for query "${query}":`, error.message);
    return [];
  }
}
