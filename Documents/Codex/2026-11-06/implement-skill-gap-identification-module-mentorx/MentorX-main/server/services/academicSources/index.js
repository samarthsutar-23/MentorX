// ---------------------------------------------------------------------------
// Academic provider registry and orchestrator.
//
// The module is not hard-coded around any single provider. To add a source,
// write a client that returns records via buildPaper() from normalize.js and
// append one entry to PROVIDERS. Nothing else changes.
//
// API KEYS: every provider here works through free public access. Keys are
// optional throughout and only raise rate limits. No paid service is used
// (spec 14, 111).
// ---------------------------------------------------------------------------

import { searchOpenAlex } from './openAlex.js';
import { searchSemanticScholar } from './semanticScholar.js';
import { searchCrossref } from './crossref.js';
import { searchArxiv } from './arxiv.js';
import { searchPubMed } from './pubmed.js';

const PROVIDER_TIMEOUT_MS = Number(process.env.RESEARCH_PROVIDER_TIMEOUT_MS) || 12000;

export const PROVIDERS = [
  {
    id: 'openalex',
    label: 'OpenAlex',
    search: searchOpenAlex,
    alwaysRun: true,
    serverSideYearFilter: true,
    optionalEnvKeys: ['OPENALEX_CONTACT_EMAIL']
  },
  {
    id: 'semanticscholar',
    label: 'Semantic Scholar',
    search: searchSemanticScholar,
    alwaysRun: true,
    serverSideYearFilter: false,
    optionalEnvKeys: ['SEMANTIC_SCHOLAR_API_KEY']
  },
  {
    id: 'arxiv',
    label: 'arXiv',
    search: searchArxiv,
    alwaysRun: true,
    serverSideYearFilter: false,
    optionalEnvKeys: []
  },
  {
    id: 'crossref',
    label: 'Crossref',
    search: searchCrossref,
    alwaysRun: true,
    serverSideYearFilter: true,
    optionalEnvKeys: ['CROSSREF_CONTACT_EMAIL']
  },
  {
    id: 'pubmed',
    label: 'PubMed',
    search: searchPubMed,
    alwaysRun: false,
    requiresHealthcare: true,
    serverSideYearFilter: true,
    optionalEnvKeys: ['NCBI_API_KEY', 'NCBI_TOOL_EMAIL']
  }
];

/**
 * Chooses providers for this request. PubMed is included only for genuinely
 * health-related projects.
 * @returns {{selected: object[], skipped: object[]}}
 */
export const selectProviders = ({ includeHealthcare = false } = {}) => {
  const selected = [];
  const skipped = [];
  for (const provider of PROVIDERS) {
    if (provider.alwaysRun) selected.push(provider);
    else if (provider.requiresHealthcare && includeHealthcare) selected.push(provider);
    else skipped.push({ id: provider.id, label: provider.label, reason: 'not a healthcare project' });
  }
  return { selected, skipped };
};

/** Wraps a provider call with its own abort timer so one slow host can't hang the request. */
const callWithTimeout = async (provider, query, options) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  try {
    const papers = await provider.search(query, { ...options, signal: controller.signal });
    return Array.isArray(papers) ? papers : [];
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Runs every (query x provider) combination in parallel and aggregates.
 *
 * This is the single place where provider failure is absorbed. Clients throw
 * a ProviderError when a source cannot be reached; that is caught here, the
 * provider is recorded as failed, and the remaining results are still returned
 * (spec 85). A provider counts as failed only when *every* one of its queries
 * failed — a partial failure still counts as succeeded, because usable results
 * came back.
 *
 * @returns {{papers, providerStatus, counts}}
 */
export const searchProviders = async (queries, providers, { limitPerQuery = 8, filters = {} } = {}) => {
  const tasks = [];

  for (const provider of providers) {
    for (const query of queries) {
      const options = { limit: limitPerQuery };
      if (provider.serverSideYearFilter) {
        options.yearFrom = filters.yearFrom ?? null;
        options.yearTo = filters.yearTo ?? null;
      }
      tasks.push(
        callWithTimeout(provider, query, options)
          .then((papers) => ({ providerId: provider.id, ok: true, papers }))
          .catch((error) => {
            // Logged server-side only; the reason is summarized for the user
            // without exposing provider internals (spec 83, 84).
            console.warn(`[research] ${provider.id} failed on "${query}": ${error.message}`);
            return { providerId: provider.id, ok: false, papers: [], reason: error.message };
          })
      );
    }
  }

  const settled = await Promise.allSettled(tasks);

  const stats = new Map(providers.map((p) => [p.id, { label: p.label, attempts: 0, failures: 0, papers: 0, reason: null }]));
  const papers = [];

  for (const outcome of settled) {
    // callWithTimeout rejections are already converted to ok:false above, so a
    // rejected settlement here would only come from an unexpected throw.
    if (outcome.status !== 'fulfilled') continue;
    const { providerId, ok, papers: found, reason } = outcome.value;
    const stat = stats.get(providerId);
    if (!stat) continue;
    stat.attempts += 1;
    if (!ok) {
      stat.failures += 1;
      if (!stat.reason) stat.reason = reason;
    }
    stat.papers += found.length;
    papers.push(...found);
  }

  const succeeded = [];
  const failed = [];
  for (const [id, stat] of stats) {
    if (stat.attempts > 0 && stat.failures === stat.attempts) {
      failed.push({ id, label: stat.label, reason: stat.reason });
    } else {
      succeeded.push({ id, label: stat.label, papers: stat.papers });
    }
  }

  return {
    papers,
    providerStatus: { succeeded, failed },
    counts: { tasks: tasks.length, rawPapers: papers.length }
  };
};
