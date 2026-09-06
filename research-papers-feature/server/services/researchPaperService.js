import AppError from '../utils/AppError.js';
import ProjectIdea from '../models/ProjectIdea.js';
import { searchSemanticScholar } from './academicSources/semanticScholar.js';
import { searchCrossref } from './academicSources/crossref.js';
import { searchArxiv } from './academicSources/arxiv.js';

// ---------------------------------------------------------------------------
// This service intentionally never invents paper metadata. Every paper it
// returns comes from a real call to Semantic Scholar, Crossref, or arXiv.
// Relevance scoring and "why this paper" explanations are computed with a
// transparent, application-defined text-overlap formula over data the
// providers actually returned (title/abstract/venue/fields of study) — never
// from claims about content that isn't present in that metadata.
// ---------------------------------------------------------------------------

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'for', 'to', 'of', 'in', 'on', 'at', 'by',
  'with', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'this', 'that', 'these', 'those', 'it', 'its',
  'as', 'from', 'into', 'about', 'using', 'use', 'used', 'can', 'will', 'would', 'should', 'could', 'their',
  'our', 'your', 'we', 'you', 'they', 'i', 'not', 'no', 'do', 'does', 'did', 'has', 'have', 'had', 'also',
  'which', 'who', 'whom', 'what', 'when', 'where', 'why', 'how', 'all', 'any', 'each', 'more', 'most', 'other',
  'some', 'such', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just', 'system', 'systems', 'project',
  'app', 'application', 'based', 'new', 'via', 'through', 'towards', 'toward', 'user', 'users'
]);

const ALLOWED_RESEARCH_TYPES = ['journal', 'conference', 'preprint', 'review', 'any'];
const ALLOWED_LIMITS = [5, 10, 15, 20];
const CURRENT_YEAR = new Date().getFullYear();

const tokenize = (text = '') => String(text)
  .toLowerCase()
  .replace(/[^a-z0-9\s-]/g, ' ')
  .split(/\s+/)
  .map((word) => word.trim())
  .filter((word) => word.length > 2 && !STOPWORDS.has(word));

const wordFrequency = (tokens) => tokens.reduce((map, token) => map.set(token, (map.get(token) || 0) + 1), new Map());

const topTerms = (tokens, count) => [...wordFrequency(tokens).entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, count)
  .map(([term]) => term);

const jaccardOverlap = (setA, setB) => {
  if (!setA.size || !setB.size) return 0;
  let intersection = 0;
  for (const item of setA) if (setB.has(item)) intersection += 1;
  const union = new Set([...setA, ...setB]).size;
  return union ? intersection / union : 0;
};

// ---------------------------------------------------------------------------
// Input validation & project resolution
// ---------------------------------------------------------------------------

export const validateResearchRequest = (body = {}) => {
  const errors = {};
  const hasProjectId = Boolean(body.projectId);
  const hasManualDetails = Boolean(body.projectTitle?.trim() || body.projectDescription?.trim());

  if (!hasProjectId && !hasManualDetails) {
    errors.project = 'Select a saved project or enter project details manually.';
  }
  if (body.projectId && typeof body.projectId !== 'string') errors.projectId = 'Invalid project reference.';

  const limit = Number(body.limit) || 10;
  if (!ALLOWED_LIMITS.includes(limit)) errors.limit = 'Choose 5, 10, 15, or 20 papers.';

  const researchType = (body.researchType || 'any').toLowerCase();
  if (!ALLOWED_RESEARCH_TYPES.includes(researchType)) errors.researchType = 'Invalid research type filter.';

  const yearFrom = body.yearFrom != null ? Number(body.yearFrom) : null;
  const yearTo = body.yearTo != null ? Number(body.yearTo) : null;
  if (yearFrom && (yearFrom < 1900 || yearFrom > CURRENT_YEAR + 1)) errors.yearFrom = 'Invalid start year.';
  if (yearTo && (yearTo < 1900 || yearTo > CURRENT_YEAR + 1)) errors.yearTo = 'Invalid end year.';
  if (yearFrom && yearTo && yearFrom > yearTo) errors.yearFrom = 'Start year must be before end year.';

  const minRelevanceScore = body.minRelevanceScore != null ? Number(body.minRelevanceScore) : 0;
  if (Number.isNaN(minRelevanceScore) || minRelevanceScore < 0 || minRelevanceScore > 100) {
    errors.minRelevanceScore = 'Minimum relevance score must be between 0 and 100.';
  }

  if (Object.keys(errors).length) throw new AppError('Validation failed.', 400, errors);

  return {
    projectId: body.projectId || null,
    manual: {
      title: body.projectTitle?.trim().slice(0, 200) || '',
      description: body.projectDescription?.trim().slice(0, 2000) || '',
      problem: body.problemStatement?.trim().slice(0, 2000) || '',
      domain: body.domain?.trim().slice(0, 100) || '',
      objectives: body.projectObjectives?.trim().slice(0, 1000) || '',
      technologyStack: Array.isArray(body.technologyStack) ? body.technologyStack.map(String).slice(0, 20) : [],
      keywords: Array.isArray(body.keywords) ? body.keywords.map(String).slice(0, 20) : [],
      researchArea: body.researchArea?.trim().slice(0, 200) || '',
      additionalRequirements: body.additionalRequirements?.trim().slice(0, 1000) || ''
    },
    filters: {
      yearFrom, yearTo, researchType, minRelevanceScore,
      openAccessOnly: Boolean(body.openAccessOnly),
      limit,
      domainOverride: body.domainFilter?.trim().slice(0, 100) || null
    }
  };
};

/**
 * Resolves the project context used for search/scoring, either from a saved
 * ProjectIdea belonging to the requesting user, or from manually entered
 * fields. userId is always taken from the authenticated request, never trusted
 * from the request body.
 */
export const resolveProjectContext = async ({ projectId, manual, userId }) => {
  if (projectId) {
    const idea = await ProjectIdea.findOne({ _id: projectId, userId });
    if (!idea) throw new AppError('Selected project was not found in your saved projects.', 404);
    return {
      title: idea.title,
      description: idea.description,
      problem: idea.problem,
      domain: idea.domain || '',
      objectives: idea.expectedOutcome || '',
      technologyStack: idea.technologyStack || [],
      keywords: idea.keyFeatures || [],
      researchArea: idea.domain || '',
      additionalRequirements: '',
      requiredSkills: idea.requiredSkills || []
    };
  }
  if (!manual.title && !manual.description) {
    throw new AppError('Select a saved project or enter project details manually.', 400);
  }
  return { ...manual, requiredSkills: [] };
};

// ---------------------------------------------------------------------------
// Keyword extraction & query generation
// ---------------------------------------------------------------------------

export const extractKeywords = (project) => {
  const explicitTerms = [
    project.domain,
    project.researchArea,
    ...(project.technologyStack || []),
    ...(project.requiredSkills || []),
    ...(project.keywords || [])
  ].filter(Boolean).map((term) => String(term).trim()).filter(Boolean);

  const corpus = [project.title, project.description, project.objectives, project.additionalRequirements]
    .filter(Boolean).join(' ');
  const problemCorpus = project.problem || '';

  const corpusTerms = topTerms(tokenize(corpus), 10);
  const problemTerms = topTerms(tokenize(problemCorpus), 6);

  const combined = [...new Set([...explicitTerms.map((t) => t.toLowerCase()), ...corpusTerms])].slice(0, 15);

  return { explicitTerms, corpusTerms, problemTerms, combined };
};

export const buildSearchQueries = (project, keywordData) => {
  const queries = new Set();
  const { explicitTerms, corpusTerms, problemTerms } = keywordData;
  const tech = (project.technologyStack || []).slice(0, 2);
  const domain = project.domain || project.researchArea || '';

  if (domain && corpusTerms.length) queries.add(`${domain} ${corpusTerms.slice(0, 2).join(' ')}`.trim());
  if (tech.length) queries.add(`${tech.join(' ')} ${corpusTerms[0] || domain || ''}`.trim());
  if (problemTerms.length) queries.add(`${problemTerms.slice(0, 3).join(' ')} ${domain}`.trim());
  if (explicitTerms.length) queries.add(explicitTerms.slice(0, 4).join(' '));
  if (project.title) queries.add(tokenize(project.title).slice(0, 6).join(' '));
  if (!queries.size && corpusTerms.length) queries.add(corpusTerms.slice(0, 5).join(' '));

  return [...queries].map((q) => q.replace(/\s+/g, ' ').trim()).filter((q) => q.length > 2).slice(0, 5);
};

// ---------------------------------------------------------------------------
// Multi-source search, dedup, filtering
// ---------------------------------------------------------------------------

const normalizeTitle = (title = '') => title.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();

const mergeDuplicates = (existing, incoming) => ({
  ...existing,
  source: existing.source === incoming.source ? existing.source : `${existing.source}, ${incoming.source}`,
  abstract: existing.abstract?.length >= (incoming.abstract?.length || 0) ? existing.abstract : incoming.abstract,
  doi: existing.doi || incoming.doi,
  journal: existing.journal || incoming.journal,
  conference: existing.conference || incoming.conference,
  pdfUrl: existing.pdfUrl || incoming.pdfUrl,
  isOpenAccess: existing.isOpenAccess || incoming.isOpenAccess,
  citationCount: existing.citationCount != null ? existing.citationCount : incoming.citationCount,
  fieldsOfStudy: [...new Set([...(existing.fieldsOfStudy || []), ...(incoming.fieldsOfStudy || [])])],
  externalIds: { ...existing.externalIds, ...Object.fromEntries(Object.entries(incoming.externalIds || {}).filter(([, v]) => v)) },
  year: existing.year || incoming.year
});

export const deduplicatePapers = (papers) => {
  const byDoi = new Map();
  const byTitle = new Map();
  const result = [];

  for (const paper of papers) {
    const doiKey = paper.doi ? paper.doi.toLowerCase() : null;
    const titleKey = normalizeTitle(paper.title);

    const existingIndex = doiKey && byDoi.has(doiKey) ? byDoi.get(doiKey) : (byTitle.has(titleKey) ? byTitle.get(titleKey) : -1);

    if (existingIndex >= 0) {
      result[existingIndex] = mergeDuplicates(result[existingIndex], paper);
    } else {
      result.push(paper);
      const index = result.length - 1;
      if (doiKey) byDoi.set(doiKey, index);
      byTitle.set(titleKey, index);
    }
  }
  return result;
};

export const searchAcademicSources = async (queries, { limitPerQuery = 8 } = {}) => {
  const searchPromises = queries.flatMap((query) => [
    searchSemanticScholar(query, { limit: limitPerQuery }),
    searchCrossref(query, { limit: limitPerQuery }),
    searchArxiv(query, { limit: limitPerQuery })
  ]);
  const settled = await Promise.allSettled(searchPromises);
  return settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
};

const matchesResearchType = (paper, researchType) => researchType === 'any' || paper.researchType === researchType;
const matchesYearRange = (paper, yearFrom, yearTo) => {
  if (!paper.year) return !yearFrom && !yearTo; // keep undated papers only when no year filter is set
  if (yearFrom && paper.year < yearFrom) return false;
  if (yearTo && paper.year > yearTo) return false;
  return true;
};

export const filterPapers = (papers, filters) => papers.filter((paper) =>
  matchesResearchType(paper, filters.researchType) &&
  matchesYearRange(paper, filters.yearFrom, filters.yearTo) &&
  (!filters.openAccessOnly || paper.isOpenAccess)
);

// ---------------------------------------------------------------------------
// Transparent relevance scoring — weights sum to 100 (spec: 30/20/15/15/10/10)
// ---------------------------------------------------------------------------

const scorePaper = (paper, project, keywordData) => {
  const paperText = `${paper.title || ''} ${paper.abstract || ''}`;
  const paperTokens = new Set(tokenize(paperText));
  const fieldsTokens = new Set((paper.fieldsOfStudy || []).map((f) => f.toLowerCase()));

  const topicCorpus = new Set(tokenize([project.title, project.description, project.objectives].filter(Boolean).join(' ')));
  const problemCorpus = new Set(tokenize(project.problem || ''));
  const domainTokens = new Set(tokenize([project.domain, project.researchArea].filter(Boolean).join(' ')));
  const methodTokens = new Set([...(project.technologyStack || []), ...(project.requiredSkills || [])].map((t) => t.toLowerCase()));
  const keywordTokens = new Set((keywordData.explicitTerms || []).map((t) => t.toLowerCase()));

  const topicSimilarity = jaccardOverlap(topicCorpus, paperTokens);
  const problemSimilarity = jaccardOverlap(problemCorpus, paperTokens);
  const domainSimilarity = Math.max(jaccardOverlap(domainTokens, paperTokens), jaccardOverlap(domainTokens, fieldsTokens));
  const methodSimilarity = Math.max(jaccardOverlap(methodTokens, paperTokens), [...methodTokens].some((t) => paperTokens.has(t)) ? 0.5 : 0);
  const keywordSimilarity = keywordTokens.size ? [...keywordTokens].filter((t) => paperTokens.has(t)).length / keywordTokens.size : 0;
  const recency = paper.year ? Math.max(0, Math.min(1, (paper.year - (CURRENT_YEAR - 12)) / 12)) : 0.3;

  const weighted = (topicSimilarity * 0.30) + (problemSimilarity * 0.20) + (domainSimilarity * 0.15) +
    (methodSimilarity * 0.15) + (keywordSimilarity * 0.10) + (recency * 0.10);

  const score = Math.round(Math.max(0, Math.min(1, weighted)) * 100);
  return { score, breakdown: { topicSimilarity, problemSimilarity, domainSimilarity, methodSimilarity, keywordSimilarity, recency } };
};

const sharedTerms = (paper, project) => {
  const paperTokens = new Set(tokenize(`${paper.title || ''} ${paper.abstract || ''}`));
  const projectTokens = tokenize([project.title, project.description, project.problem, project.objectives, ...(project.technologyStack || []), ...(project.keywords || [])].filter(Boolean).join(' '));
  const seen = new Set();
  const overlap = [];
  for (const term of projectTokens) {
    if (paperTokens.has(term) && !seen.has(term)) { seen.add(term); overlap.push(term); }
    if (overlap.length >= 5) break;
  }
  return overlap;
};

const explainRelevance = (paper, project, overlap) => {
  const domainLabel = project.domain || project.researchArea || 'your project\'s domain';
  if (!paper.abstract && overlap.length === 0) {
    return `This paper's title relates to ${domainLabel}, but no abstract was available from ${paper.source} to confirm a closer topical match — review the full text before relying on it.`;
  }
  if (overlap.length === 0) {
    return `This paper was retrieved from ${paper.source} for a search related to ${domainLabel}. Its metadata did not show strong keyword overlap with your project, so treat it as a broader background reference rather than a close match.`;
  }
  const termList = overlap.slice(0, 4).join(', ');
  return `This paper is relevant because its ${paper.abstract ? 'abstract' : 'title'} discusses ${termList}, which overlaps with your project's focus on ${domainLabel}.`;
};

const projectBenefits = (paper) => {
  const benefits = [];
  if (paper.researchType === 'review') benefits.push('Provides a survey of existing approaches, useful for your literature review section.');
  if (typeof paper.citationCount === 'number' && paper.citationCount >= 50) benefits.push('Widely cited work that can add credibility to your literature review.');
  if (paper.abstract) benefits.push('Its abstract can help you understand existing methods and identify gaps your project can address.');
  if (paper.isOpenAccess) benefits.push('Open access, so the full text is available for a deeper methodology review.');
  if (!benefits.length) benefits.push('Can serve as a reference point once you review its full text for methodology details.');
  return benefits;
};

// ---------------------------------------------------------------------------
// Top-level orchestration
// ---------------------------------------------------------------------------

export const recommendPapers = async (project, filters) => {
  const keywordData = extractKeywords(project);
  const queries = buildSearchQueries(project, keywordData);
  if (!queries.length) throw new AppError('Not enough project detail was provided to search for research papers.', 400);

  const rawCandidates = await searchAcademicSources(queries, { limitPerQuery: 8 });
  const deduped = deduplicatePapers(rawCandidates);
  const typeAndYearFiltered = filterPapers(deduped, filters);

  const scored = typeAndYearFiltered.map((paper) => {
    const { score } = scorePaper(paper, project, keywordData);
    const overlap = sharedTerms(paper, project);
    return {
      ...paper,
      relevanceScore: score,
      relevanceExplanation: explainRelevance(paper, project, overlap),
      projectBenefits: projectBenefits(paper),
      keywords: overlap
    };
  });

  const aboveThreshold = scored.filter((paper) => paper.relevanceScore >= filters.minRelevanceScore);
  const ranked = aboveThreshold.sort((a, b) => b.relevanceScore - a.relevanceScore).slice(0, filters.limit);

  return { papers: ranked, totalCandidatesFound: deduped.length, queriesUsed: queries };
};

// ---------------------------------------------------------------------------
// Abstract-based analysis for Literature Review Summary & Compare Papers
// ---------------------------------------------------------------------------

const splitSentences = (text = '') => text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);

const findSentence = (sentences, matchers, fallbackIndex = null) => {
  const found = sentences.find((sentence) => matchers.some((word) => sentence.toLowerCase().includes(word)));
  if (found) return found;
  return fallbackIndex != null && sentences[fallbackIndex] ? sentences[fallbackIndex] : null;
};

/**
 * Produces a concise, extractive summary from a paper's abstract only.
 * Never fabricates content: every field is either a sentence pulled directly
 * from the supplied abstract, or an explicit "not stated" / "not available" note.
 */
export const analyzePaperAbstract = (paper, project) => {
  if (!paper.abstract || !paper.abstract.trim()) {
    return {
      title: paper.title,
      year: paper.year || paper.publicationYear || null,
      objective: 'Not available — no abstract was returned for this paper by its source.',
      methodology: 'Not available — no abstract was returned for this paper by its source.',
      dataset: 'Not available — no abstract was returned for this paper by its source.',
      keyFindings: 'Not available — no abstract was returned for this paper by its source.',
      limitations: 'Not stated.',
      domain: (paper.fieldsOfStudy && paper.fieldsOfStudy[0]) || project.domain || 'Not specified',
      relevanceToProject: explainRelevance(paper, project, sharedTerms(paper, project)),
      basedOnAbstractOnly: false,
      note: 'The full text was not accessed; only title and metadata could be retrieved for this paper.'
    };
  }

  const sentences = splitSentences(paper.abstract);
  const objective = findSentence(sentences, ['we propose', 'this paper presents', 'aims to', 'we present', 'we introduce', 'we study'], 0);

  // Search the remaining sentences first so each field surfaces a distinct
  // sentence where possible, falling back to any match (including a repeat
  // of the objective sentence) only if nothing else in the abstract fits.
  const remaining = sentences.filter((sentence) => sentence !== objective);
  const pick = (matchers) => findSentence(remaining, matchers) || findSentence(sentences, matchers);

  const methodology = pick(['using', 'method', 'approach', 'model', 'algorithm', 'framework', 'experiment']);
  const dataset = pick(['dataset', 'corpus', 'benchmark data']);
  const keyFindings = pick(['results', 'show', 'shows', 'achieve', 'achieves', 'demonstrate', 'outperform', 'accuracy', 'improve']);
  const limitations = pick(['however', 'limitation', 'future work', 'challenge', 'remains']);

  return {
    title: paper.title,
    year: paper.year || paper.publicationYear || null,
    objective: objective || 'Not clearly stated in the available abstract.',
    methodology: methodology && methodology !== objective ? methodology : 'Not clearly separable from the available abstract; see the full abstract for methodology details.',
    dataset: dataset && dataset !== objective ? dataset : 'Not specified in the available abstract.',
    keyFindings: keyFindings && keyFindings !== objective ? keyFindings : 'Not clearly stated in the available abstract.',
    limitations: limitations && limitations !== objective ? limitations : 'Not stated in the available abstract.',
    domain: (paper.fieldsOfStudy && paper.fieldsOfStudy[0]) || project.domain || 'Not specified',
    relevanceToProject: explainRelevance(paper, project, sharedTerms(paper, project)),
    basedOnAbstractOnly: true,
    note: 'This summary is based only on the publicly available abstract/metadata, not the full paper text.'
  };
};
