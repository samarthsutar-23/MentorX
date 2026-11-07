// arXiv API client.
// Docs: https://info.arxiv.org/help/api/user-manual.html
//
// Free, no key. The response is an Atom XML feed, parsed here with a small
// dependency-free extractor rather than pulling in an XML library.
import { ProviderError, buildPaper, cleanTerms } from './normalize.js';

const ENDPOINT = 'https://export.arxiv.org/api/query';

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

const tagText = (xml, tag) => {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return match ? decode(match[1].replace(/<[^>]+>/g, ' ')) : null;
};

const authorNames = (entryXml) => matchAll(entryXml, '<author>([\\s\\S]*?)</author>')
  .map((m) => tagText(m[1], 'name'));

const linkByPredicate = (entryXml, predicate) => {
  for (const [tag] of matchAll(entryXml, '<link[^>]*/?>').map((m) => [m[0]])) {
    if (predicate(tag)) {
      const href = tag.match(/href="([^"]+)"/);
      if (href) return decode(href[1]);
    }
  }
  return null;
};

const categories = (entryXml) => matchAll(entryXml, '<category[^>]*/?>')
  .map((m) => m[0].match(/term="([^"]+)"/)?.[1])
  .filter(Boolean);

/** "http://arxiv.org/abs/2101.00001v2" -> "2101.00001" */
const arxivIdFrom = (absUrl) => {
  if (!absUrl) return null;
  const match = absUrl.match(/abs\/(.+?)(v\d+)?$/);
  return match ? match[1] : null;
};

/**
 * Search arXiv.
 *
 * Throws ProviderError if the source cannot be queried; returns [] when the
 * query ran but matched nothing.
 *
 * arXiv records are always preprints and always full-text open (arXiv hosts
 * the PDF itself), so openAccess is true rather than inferred. Citation counts
 * are not provided by this API, so they stay null rather than 0.
 */
export async function searchArxiv(query, { limit = 10, signal } = {}) {
  try {
    const params = new URLSearchParams({
      search_query: `all:${query}`,
      start: '0',
      max_results: String(Math.min(Math.max(limit, 1), 20)),
      sortBy: 'relevance',
      sortOrder: 'descending'
    });

    const response = await fetch(`${ENDPOINT}?${params.toString()}`, { signal });
    if (!response.ok) throw new ProviderError('arXiv', `HTTP ${response.status}`);

    const xml = await response.text();
    const entries = matchAll(xml, '<entry>([\\s\\S]*?)</entry>').map((m) => m[1]);

    return entries.map((entryXml) => {
      const absUrl = tagText(entryXml, 'id');
      const arxivId = arxivIdFrom(absUrl);
      const published = tagText(entryXml, 'published');
      const pdfUrl = linkByPredicate(entryXml, (tag) => /title="pdf"/.test(tag) || /application\/pdf/.test(tag));
      return buildPaper({
        source: 'arXiv',
        providerKey: 'arxiv',
        providerId: arxivId,
        title: tagText(entryXml, 'title'),
        authors: authorNames(entryXml),
        publicationYear: published ? Number(published.slice(0, 4)) : null,
        journal: tagText(entryXml, 'arxiv:journal_ref'),
        conference: null,
        abstract: tagText(entryXml, 'summary'),
        doi: tagText(entryXml, 'arxiv:doi'),
        externalIds: { arxivId },
        paperUrl: absUrl,
        pdfUrl: pdfUrl || (arxivId ? `https://arxiv.org/pdf/${arxivId}` : null),
        alwaysOpen: true, // arXiv hosts the full text openly.
        citationCount: undefined, // Not exposed by this API -> null.
        keywords: cleanTerms(categories(entryXml)),
        researchType: 'preprint'
      });
    }).filter(Boolean);
  } catch (error) {
    // Re-raised as a ProviderError so the orchestrator can mark this source
    // as failed rather than mistaking an outage for "no matches". The
    // orchestrator absorbs it, so one provider going down never fails the
    // whole search.
    if (error instanceof ProviderError) throw error;
    if (error.name === 'AbortError') throw new ProviderError('arXiv', 'timed out');
    throw new ProviderError('arXiv', error.message);
  }
}
