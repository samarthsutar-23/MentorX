// ---------------------------------------------------------------------------
// researchPaperService.js
//
// Pipeline (spec 26, 73):
//   project context -> Gemini/deterministic understanding -> research concepts
//     -> query generation -> parallel provider search -> normalization
//     -> deduplication -> filtering -> scoring -> ranking -> top N
//     -> grounded explanations -> results
//
// Gemini is called for project understanding once, and for explanations only
// on the final top-N papers — never on every candidate.
//
// GROUNDING CONTRACT
//   All paper metadata comes from an academic provider response. Gemini only
//   interprets the user's project and phrases explanations about metadata that
//   was actually retrieved. It never supplies a paper fact or a score.
// ---------------------------------------------------------------------------

import AppError from '../utils/AppError.js';
import { selectProviders, searchProviders } from './academicSources/index.js';
import { FILTERABLE_RESEARCH_TYPES } from './academicSources/normalize.js';
import { analyzeProjectForResearch, explainPaperRelevance, isGeminiAvailable, configuredModelLabel } from './researchGeminiAdapter.js';
import {
  fallbackProjectAnalysis, sharedTerms, tokenize, tokenizeAcademic,
  ACADEMIC_METHOD_TERMS, UI_AND_PLUMBING_TECH
} from './researchConceptFallback.js';
import { isHealthcareProject } from './projectContextService.js';

const CURRENT_YEAR = new Date().getFullYear();
const ALLOWED_LIMITS = [5, 10, 15, 20];
const MAX_QUERY_LENGTH = 160;

/**
 * Seven-component weighting (spec 41). Sums to 1.0.
 * Recency is deliberately small so a recent but generic paper cannot outrank a
 * highly relevant older one (spec 48).
 */
export const SCORE_WEIGHTS = {
  topic: 0.30,
  problem: 0.20,
  domain: 0.15,
  method: 0.15,
  keywords: 0.10,
  objective: 0.05,
  recency: 0.05
};

// ---------------------------------------------------------------------------
// Backend validation (never relies on the frontend) — spec 70
// ---------------------------------------------------------------------------

const clampText = (value, maxLength) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLength);

const parseList = (value, max, maxItemLength = 80) => {
  const items = Array.isArray(value) ? value : String(value ?? '').split(',');
  return [...new Set(items.map((item) => clampText(item, maxItemLength)).filter(Boolean))].slice(0, max);
};

export const validateResearchRequest = (body = {}) => {
  const errors = {};

  const projectId = body.projectId ? clampText(body.projectId, 64) : null;
  if (projectId && !/^[a-fA-F0-9]{24}$/.test(projectId)) errors.projectId = 'That project reference is not valid.';

  const manual = {
    title: clampText(body.projectTitle, 200),
    description: clampText(body.projectDescription, 2000),
    problem: clampText(body.problemStatement, 2000),
    domain: clampText(body.domain, 100),
    researchArea: clampText(body.researchArea, 200),
    objectives: clampText(body.projectObjectives, 1000),
    additionalRequirements: clampText(body.additionalRequirements, 1000),
    targetUsers: parseList(body.targetUsers, 15),
    technologyStack: parseList(body.technologyStack, 25),
    requiredSkills: parseList(body.requiredSkills, 25),
    keyFeatures: parseList(body.keyFeatures, 20, 140),
    keywords: parseList(body.keywords, 20, 100)
  };

  if (!projectId) {
    if (!manual.title) errors.projectTitle = 'Project title is required.';
    else if (manual.title.length < 4) errors.projectTitle = 'Project title is too short to search on.';
    if (!manual.description) errors.projectDescription = 'Project description is required.';
    else if (manual.description.length < 25) errors.projectDescription = 'Add a little more detail so the search can be project-specific (at least 25 characters).';
  }

  const limit = Number(body.limit ?? 10);
  if (!ALLOWED_LIMITS.includes(limit)) errors.limit = 'Choose 5, 10, 15 or 20 papers.';

  const researchType = clampText(body.researchType || 'any', 20).toLowerCase();
  if (!FILTERABLE_RESEARCH_TYPES.includes(researchType)) errors.researchType = 'That research type is not valid.';

  const yearFrom = body.yearFrom == null || body.yearFrom === '' ? null : Number(body.yearFrom);
  const yearTo = body.yearTo == null || body.yearTo === '' ? null : Number(body.yearTo);
  if (yearFrom !== null && (!Number.isInteger(yearFrom) || yearFrom < 1900 || yearFrom > CURRENT_YEAR + 1)) {
    errors.yearFrom = `Start year must be between 1900 and ${CURRENT_YEAR + 1}.`;
  }
  if (yearTo !== null && (!Number.isInteger(yearTo) || yearTo < 1900 || yearTo > CURRENT_YEAR + 1)) {
    errors.yearTo = `End year must be between 1900 and ${CURRENT_YEAR + 1}.`;
  }
  if (yearFrom !== null && yearTo !== null && yearFrom > yearTo) errors.yearFrom = 'Start year must not be after the end year.';

  const minRelevanceScore = Number(body.minRelevanceScore ?? 0);
  if (!Number.isFinite(minRelevanceScore) || minRelevanceScore < 0 || minRelevanceScore > 100) {
    errors.minRelevanceScore = 'Minimum relevance must be between 0 and 100.';
  }
  let openAccessOnly = false;
  if (body.openAccessOnly === true || body.openAccessOnly === false) {
    openAccessOnly = body.openAccessOnly;
  } else if (typeof body.openAccessOnly === 'string') {
    const normalized = body.openAccessOnly.trim().toLowerCase();
    if (normalized === 'true') openAccessOnly = true;
    else if (normalized !== 'false') errors.openAccessOnly = 'Open-access filtering must be true or false.';
  } else if (body.openAccessOnly !== undefined) {
    errors.openAccessOnly = 'Open-access filtering must be true or false.';
  }

  if (Object.keys(errors).length) throw new AppError('Validation failed.', 400, errors);

  return {
    projectId,
    manual,
    filters: {
      yearFrom,
      yearTo,
      researchType,
      minRelevanceScore,
      openAccessOnly,
      limit,
      domainFilter: clampText(body.domainFilter, 100) || null
    }
  };
};

// ---------------------------------------------------------------------------
// Deduplication — DOI, then provider id, then normalized title (spec 37)
// ---------------------------------------------------------------------------

const normalizeTitle = (title = '') => String(title)
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')      // strip accents
  .replace(/[\u2010-\u2015]/g, '-')     // unify dash variants
  .replace(/[^a-z0-9\s-]/g, ' ')        // drop punctuation
  .replace(/\s+/g, ' ')
  .trim();

/** Merges a duplicate into the record already kept, preferring richer metadata. */
const mergePapers = (kept, incoming) => {
  const sources = new Set(String(kept.source).split(', ').filter(Boolean));
  sources.add(incoming.source);

  // openAccess is tri-state: a definite true or false beats unknown (null),
  // and true beats false because a provider that found an OA copy has
  // positive evidence the other simply lacked.
  const mergeOpenAccess = (a, b) => {
    if (a === true || b === true) return true;
    if (a === false || b === false) return false;
    return null;
  };

  return {
    ...kept,
    source: [...sources].join(', '),
    abstract: (incoming.abstract?.length || 0) > (kept.abstract?.length || 0) ? incoming.abstract : kept.abstract,
    doi: kept.doi || incoming.doi,
    externalId: kept.externalId || incoming.externalId,
    publicationYear: kept.publicationYear ?? incoming.publicationYear,
    journal: kept.journal || incoming.journal,
    conference: kept.conference || incoming.conference,
    paperUrl: kept.paperUrl || incoming.paperUrl,
    pdfUrl: kept.pdfUrl || incoming.pdfUrl,
    openAccess: mergeOpenAccess(kept.openAccess, incoming.openAccess),
    citationCount: kept.citationCount ?? incoming.citationCount,
    authors: kept.authors?.length ? kept.authors : (incoming.authors || []),
    keywords: [...new Set([...(kept.keywords || []), ...(incoming.keywords || [])])].slice(0, 10),
    externalIds: { ...kept.externalIds, ...Object.fromEntries(Object.entries(incoming.externalIds || {}).filter(([, v]) => v)) },
    // Prefer a concrete type over the generic fallback.
    researchType: kept.researchType === 'other' ? incoming.researchType : kept.researchType
  };
};

export const deduplicatePapers = (papers) => {
  const indexByKey = new Map();
  const result = [];

  for (const paper of papers) {
    if (!paper?.title) continue;

    // Key precedence matters: DOI is authoritative, provider ids are next, and
    // normalized title is the last resort for records lacking both.
    const keys = [];
    if (paper.doi) keys.push(`doi:${paper.doi.toLowerCase()}`);
    for (const [name, value] of Object.entries(paper.externalIds || {})) {
      if (value && name !== 'doi') keys.push(`${name}:${String(value).toLowerCase()}`);
    }
    keys.push(`title:${normalizeTitle(paper.title)}`);

    const existing = keys.map((key) => indexByKey.get(key)).find((index) => index !== undefined);

    if (existing !== undefined) {
      result[existing] = mergePapers(result[existing], paper);
      for (const key of keys) if (!indexByKey.has(key)) indexByKey.set(key, existing);
    } else {
      result.push(paper);
      const index = result.length - 1;
      for (const key of keys) indexByKey.set(key, index);
    }
  }
  return result;
};

// ---------------------------------------------------------------------------
// Filtering — spec 38
// ---------------------------------------------------------------------------

export const filterPapers = (papers, filters) => papers.filter((paper) => {
  if (filters.researchType !== 'any' && paper.researchType !== filters.researchType) return false;

  // Tri-state aware: only a definite false is excluded. An unknown (null)
  // open-access status is kept, because discarding it would hide papers that
  // may well be open (spec 52).
  if (filters.openAccessOnly && paper.openAccess === false) return false;

  if (filters.yearFrom || filters.yearTo) {
    if (paper.publicationYear == null) return false; // cannot satisfy a year filter
    if (filters.yearFrom && paper.publicationYear < filters.yearFrom) return false;
    if (filters.yearTo && paper.publicationYear > filters.yearTo) return false;
  }
  return true;
});

// ---------------------------------------------------------------------------
// Relevance scoring — transparent, application-defined (spec 40-48)
// ---------------------------------------------------------------------------

const jaccard = (a, b) => {
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const item of a) if (b.has(item)) intersection += 1;
  return intersection / new Set([...a, ...b]).size;
};

const coverage = (needles, haystack) => {
  if (!needles.size) return 0;
  let hits = 0;
  for (const needle of needles) if (haystack.has(needle)) hits += 1;
  return hits / needles.size;
};

/**
 * Overlap in both directions, combined as a harmonic mean.
 *
 * One-directional coverage under-reports for topic similarity: a long project
 * description has many tokens, so "fraction of project words found in the
 * paper" stays low even for an on-target paper. Measuring the reverse as well
 * keeps strong matches from being penalised for description length.
 */
const bidirectional = (a, b) => {
  const forward = coverage(a, b);
  const backward = coverage(b, a);
  return forward === 0 || backward === 0 ? 0 : (2 * forward * backward) / (forward + backward);
};

/** Multi-word concepts have to be matched against raw text, not a token set. */
const phraseHits = (phrases, text) => {
  if (!phrases.length) return 0;
  const haystack = ` ${text.toLowerCase()} `;
  let hits = 0;
  for (const phrase of phrases) if (haystack.includes(` ${phrase.toLowerCase()} `)) hits += 1;
  return hits / phrases.length;
};

/**
 * Method/technology similarity (spec 43, 47).
 *
 * Methodological concepts ("recommendation systems", "computer vision") carry
 * the component; UI and plumbing technologies ("React", "MongoDB") are capped
 * at a small contribution so they cannot dominate academic relevance.
 */
const methodSimilarity = (project, concepts, paperText, paperTokens) => {
  const declared = [...(project.technologyStack || []), ...(project.requiredSkills || [])].map((t) => String(t).toLowerCase());
  const methodPhrases = [...new Set([
    ...declared.filter((t) => ACADEMIC_METHOD_TERMS.has(t)),
    ...(concepts.methodologies || []).map((m) => m.toLowerCase()),
    ...(concepts.technicalConcepts || []).map((t) => t.toLowerCase()).filter((t) => ACADEMIC_METHOD_TERMS.has(t))
  ])];

  const academicScore = methodPhrases.length
    ? Math.max(phraseHits(methodPhrases, paperText), coverage(new Set(tokenizeAcademic(methodPhrases.join(' '))), paperTokens))
    : 0;

  // UI/plumbing terms contribute at most 0.15 of this component.
  const uiTerms = declared.filter((t) => UI_AND_PLUMBING_TECH.has(t));
  const uiScore = uiTerms.length ? phraseHits(uiTerms, paperText) * 0.15 : 0;

  return methodPhrases.length ? Math.max(academicScore, uiScore) : uiScore;
};

/**
 * Scores one paper and returns a breakdown whose component values are the
 * actual weighted point contributions, so they sum to relevanceScore (spec 42).
 *
 * When the project has no objectives field — which is the case for a saved
 * ProjectIdea, since that schema has no such field (spec 44) — the objective
 * component is dropped and its weight is redistributed proportionally across
 * the remaining components. Without this, saved projects would be capped 5
 * points below manual ones for no substantive reason.
 */
export const scorePaper = (paper, project, concepts) => {
  const paperText = `${paper.title || ''} ${paper.abstract || ''} ${(paper.keywords || []).join(' ')}`;
  const paperTokens = new Set(tokenize(paperText));
  const paperSubjectTokens = new Set(tokenize((paper.keywords || []).join(' ')));

  const topicTokens = new Set(tokenizeAcademic([
    project.title, project.description, project.solution, project.expectedOutcome,
    ...(concepts.researchTopics || [])
  ].filter(Boolean).join(' ')));

  const problemTokens = new Set(tokenizeAcademic([project.problem, ...(project.targetUsers || [])].filter(Boolean).join(' ')));
  const domainTokens = new Set(tokenize([project.domain, project.researchArea].filter(Boolean).join(' ')));
  const keywordTokens = new Set(tokenizeAcademic([
    ...(project.keywords || []), ...(project.keyFeatures || []), ...(concepts.researchKeywords || [])
  ].join(' ')));
  const objectiveTokens = new Set(tokenizeAcademic(project.objectives || ''));

  const raw = {
    topic: Math.max(bidirectional(topicTokens, paperTokens), jaccard(topicTokens, paperTokens)),
    problem: Math.max(bidirectional(problemTokens, paperTokens), coverage(problemTokens, paperTokens)),
    domain: Math.max(coverage(domainTokens, paperTokens), coverage(domainTokens, paperSubjectTokens)),
    method: methodSimilarity(project, concepts, paperText, paperTokens),
    keywords: coverage(keywordTokens, paperTokens),
    objective: objectiveTokens.size ? Math.max(bidirectional(objectiveTokens, paperTokens), coverage(objectiveTokens, paperTokens)) : 0,
    recency: paper.publicationYear
      ? Math.max(0, Math.min(1, (paper.publicationYear - (CURRENT_YEAR - 12)) / 12))
      : 0.25
  };

  // Redistribute the objective weight when the project genuinely has no
  // objectives, rather than scoring a guaranteed zero for that slot.
  const active = { ...SCORE_WEIGHTS };
  if (!objectiveTokens.size) {
    const spare = active.objective;
    delete active.objective;
    const total = Object.values(active).reduce((sum, w) => sum + w, 0);
    for (const key of Object.keys(active)) active[key] += (active[key] / total) * spare;
  }

  const scoreBreakdown = {};
  let score = 0;
  for (const [component, weight] of Object.entries(active)) {
    const points = Math.max(0, Math.min(1, raw[component])) * weight * 100;
    scoreBreakdown[component] = Math.round(points);
    score += points;
  }

  const relevanceScore = Math.round(Math.max(0, Math.min(100, score)));

  // Rounding each component independently can drift a point or two from the
  // rounded total; absorb the difference into the largest component so the
  // breakdown the user sees always adds up to the score they see.
  const breakdownTotal = Object.values(scoreBreakdown).reduce((sum, v) => sum + v, 0);
  const drift = relevanceScore - breakdownTotal;
  if (drift !== 0) {
    const largest = Object.entries(scoreBreakdown).sort((a, b) => b[1] - a[1])[0];
    if (largest) scoreBreakdown[largest[0]] = Math.max(0, largest[1] + drift);
  }

  return { relevanceScore, scoreBreakdown, objectiveApplied: objectiveTokens.size > 0 };
};

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

export const recommendPapers = async (project, filters) => {
  // 1. Understand the project (Gemini when available, deterministic otherwise).
  let concepts;
  try {
    concepts = await analyzeProjectForResearch(project);
  } catch (error) {
    console.warn(`[research] project analysis failed (${error.message}); using deterministic extraction.`);
    concepts = { ...fallbackProjectAnalysis(project), generatedBy: 'local' };
  }

  const queries = (concepts.researchQueries || [])
    .map((query) => String(query).slice(0, MAX_QUERY_LENGTH).trim())
    .filter(Boolean)
    .slice(0, 6);

  if (!queries.length) {
    throw new AppError('There is not enough project detail to build a research search. Add a longer description, a problem statement, or a few keywords.', 400);
  }

  // 2. Choose providers. PubMed only for genuinely health-related projects.
  const { selected, skipped } = selectProviders({ includeHealthcare: isHealthcareProject(project) });

  // 3. Search in parallel, then normalize, dedupe, filter.
  const limitPerQuery = Math.max(5, Math.ceil((filters.limit * 2) / queries.length));
  const { papers: rawPapers, providerStatus } = await searchProviders(queries, selected, { limitPerQuery, filters });

  if (!rawPapers.length && providerStatus.succeeded.length === 0) {
    throw new AppError('No academic source could be reached right now. Please try again in a moment.', 503);
  }

  const deduped = deduplicatePapers(rawPapers);
  const filtered = filterPapers(deduped, filters);

  // 4. Score and rank BEFORE writing explanations, so Gemini is only consulted
  //    about the papers that will actually be shown (spec 73).
  const scored = filtered.map((paper) => ({ ...paper, ...scorePaper(paper, project, concepts) }));

  const ranked = scored
    .filter((paper) => paper.relevanceScore >= filters.minRelevanceScore)
    .sort((a, b) => b.relevanceScore - a.relevanceScore
      || (b.scoreBreakdown.topic || 0) - (a.scoreBreakdown.topic || 0)
      || (b.publicationYear || 0) - (a.publicationYear || 0))
    .slice(0, filters.limit);

  // 5. Grounded explanations, in parallel, each degrading independently.
  const papers = await Promise.all(ranked.map(async (paper) => {
    const overlap = sharedTerms(paper, project);
    let explanation;
    try {
      explanation = await explainPaperRelevance(paper, project, overlap);
    } catch (error) {
      console.warn(`[research] explanation failed (${error.message}); using deterministic text.`);
      explanation = { relevanceExplanation: '', projectBenefits: [], generatedBy: 'local' };
    }
    const { objectiveApplied, ...rest } = paper;
    return {
      ...rest,
      matchedTerms: overlap,
      relevanceExplanation: explanation.relevanceExplanation,
      projectBenefits: explanation.projectBenefits,
      explanationSource: explanation.generatedBy
    };
  }));

  return {
    papers,
    concepts,
    meta: {
      relevanceScoreNote: 'Relevance is an AI-based relevance estimate calculated by this application, not a scientifically exact measurement.',
      citationCountNote: 'Citation count is shown as an additional reference signal only.',
      scoreWeights: SCORE_WEIGHTS,
      objectiveComponentApplied: Boolean(scored[0]?.objectiveApplied),
      conceptsGeneratedBy: concepts.generatedBy,
      geminiAvailable: await isGeminiAvailable(),
      geminiModel: configuredModelLabel(),
      queriesUsed: queries,
      providersQueried: selected.map((p) => p.label),
      providersSucceeded: providerStatus.succeeded.map((p) => p.label),
      providersFailed: providerStatus.failed.map((p) => p.label),
      providersSkipped: skipped.map((p) => `${p.label} (${p.reason})`),
      totalCandidates: rawPapers.length,
      afterDeduplication: deduped.length,
      afterFilters: filtered.length
    }
  };
};

// ---------------------------------------------------------------------------
// Abstract-based analysis: literature review + comparison (spec 62, 63)
// ---------------------------------------------------------------------------

const NOT_IN_ABSTRACT = 'Not stated in the available abstract.';
const NOT_RETRIEVED = 'Not available from retrieved metadata.';
export const ABSTRACT_ANALYSIS_NOTE = 'This analysis is based on the available abstract and metadata.';
export const METADATA_ONLY_NOTE = 'This analysis is based on retrieved metadata only; no abstract was returned for this paper.';

const splitSentences = (text = '') => String(text)
  .split(/(?<=[.!?])\s+/)
  .map((sentence) => sentence.trim())
  .filter((sentence) => sentence.length > 10);

/**
 * Extractive, non-generative analysis of one paper.
 *
 * Every field is either a sentence lifted verbatim from the retrieved abstract
 * or an explicit "not stated" marker. Nothing is inferred, which is what keeps
 * the comparison table honest when the full text was never accessible.
 */
export const analyzePaperAbstract = (paper, project) => {
  const base = {
    title: paper.title,
    publicationYear: paper.publicationYear ?? null,
    source: paper.source || 'Unknown',
    domain: (paper.keywords && paper.keywords[0]) || project?.domain || NOT_RETRIEVED,
    researchType: paper.researchType || 'other',
    relevanceScore: paper.relevanceScore ?? null,
    relevanceToProject: paper.relevanceExplanation || NOT_RETRIEVED
  };

  if (!paper.abstract || !paper.abstract.trim()) {
    return {
      ...base,
      objective: NOT_RETRIEVED,
      methodology: NOT_RETRIEVED,
      dataset: NOT_RETRIEVED,
      keyFindings: NOT_RETRIEVED,
      limitations: NOT_RETRIEVED,
      basedOn: 'metadata',
      note: METADATA_ONLY_NOTE
    };
  }

  const sentences = splitSentences(paper.abstract);
  const used = new Set();

  const pick = (matchers) => {
    const found = sentences.find((sentence) => !used.has(sentence)
      && matchers.some((word) => sentence.toLowerCase().includes(word)));
    if (found) { used.add(found); return found; }
    return null;
  };

  const objective = pick(['we propose', 'we present', 'we introduce', 'we develop', 'this paper', 'this study', 'this work', 'aims to', 'objective', 'purpose'])
    || (sentences[0] ? (used.add(sentences[0]), sentences[0]) : null);
  const methodology = pick(['method', 'approach', 'model', 'algorithm', 'framework', 'architecture', 'technique', 'we use', 'we apply', 'trained', 'implemented']);
  const keyFindings = pick(['result', 'results', 'achieve', 'achieves', 'achieved', 'accuracy', 'outperform', 'demonstrate', 'shows that', 'improvement', 'f1', 'precision', 'recall']);
  // Limitations are matched BEFORE dataset: a sentence like "However, the
  // dataset covers only one region" is a limitation that merely contains the
  // word "dataset", so the more distinctive signal must claim it first.
  const limitations = pick(['however', 'limitation', 'limitations', 'future work', 'challenge', 'challenges', 'remains', 'constrain', 'only', 'restricted']);
  const dataset = pick(['dataset', 'datasets', 'corpus', 'benchmark', 'samples', 'records', 'participants', 'collected', 'images']);

  return {
    ...base,
    objective: objective || NOT_IN_ABSTRACT,
    methodology: methodology || NOT_IN_ABSTRACT,
    dataset: dataset || NOT_IN_ABSTRACT,
    keyFindings: keyFindings || NOT_IN_ABSTRACT,
    limitations: limitations || NOT_IN_ABSTRACT,
    basedOn: 'abstract',
    note: ABSTRACT_ANALYSIS_NOTE
  };
};
