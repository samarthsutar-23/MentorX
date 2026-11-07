// ---------------------------------------------------------------------------
// researchPaperController.js
//
// SECURITY INVARIANT (spec 24, 25, 58)
//   userId always comes from req.user._id, which the existing protect
//   middleware populates from the verified JWT. No handler here reads a userId
//   from the body, query or params, and every database operation is scoped by
//   that authenticated id. A user therefore cannot read, write against, or
//   delete another user's data.
//
// Error messages are written for end users. Provider internals, stack traces,
// database errors and key material never reach the response (spec 84).
// ---------------------------------------------------------------------------

import mongoose from 'mongoose';
import ResearchPaper from '../models/ResearchPaper.js';
import ProjectIdea from '../models/ProjectIdea.js';
import AppError from '../utils/AppError.js';
import { cleanAbstract, cleanAuthors, cleanTerms, normalizeDoi, safeUrl } from '../services/academicSources/normalize.js';
import {
  validateResearchRequest,
  recommendPapers,
  analyzePaperAbstract
} from '../services/researchPaperService.js';
import {
  contextFromSavedProject,
  contextFromManualInput,
  publicProjectSummary
} from '../services/projectContextService.js';

const assertObjectId = (value, label) => {
  if (!mongoose.Types.ObjectId.isValid(value)) throw new AppError(`That ${label} is not a valid identifier.`, 400);
  return value;
};

/** Normalized title key, matching the deduplication rule in the service. */
const normalizeTitle = (title = '') => String(title)
  .toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * POST /api/research-papers/recommend
 * Body: { projectId } for a saved ProjectIdea, or the manual project fields.
 */
export const getRecommendations = async (req, res, next) => {
  try {
    const { projectId, manual, filters } = validateResearchRequest(req.body);

    // Ownership is enforced inside contextFromSavedProject, which scopes the
    // lookup to the authenticated user id.
    const project = projectId
      ? await contextFromSavedProject(projectId, req.user._id)
      : contextFromManualInput(manual);

    // The domain filter narrows this request only; the stored ProjectIdea is
    // never mutated.
    if (filters.domainFilter) project.domain = filters.domainFilter;

    const { papers, concepts, meta } = await recommendPapers(project, filters);

    res.status(200).json({
      success: true,
      project: publicProjectSummary(project),
      concepts: {
        researchTopics: concepts.researchTopics,
        researchKeywords: concepts.researchKeywords,
        technicalConcepts: concepts.technicalConcepts,
        methodologies: concepts.methodologies,
        generatedBy: concepts.generatedBy
      },
      papers,
      meta
    });
  } catch (error) { next(error); }
};

/**
 * POST /api/research-papers/analyze
 * Powers both "Generate Literature Review Summary" and "Compare Papers".
 *
 * Papers are echoed back from a previous recommend response rather than
 * re-fetched, so no provider or Gemini call happens here. Analysis is purely
 * extractive over the abstract that was already retrieved.
 */
export const analyzePapers = async (req, res, next) => {
  try {
    const { papers, project } = req.body || {};
    if (!Array.isArray(papers) || papers.length === 0) throw new AppError('Select at least one paper to analyze.', 400);
    if (papers.length > 20) throw new AppError('You can analyze at most 20 papers at once.', 400);

    const context = project && typeof project === 'object' ? project : {};
    const analyses = papers
      .filter((paper) => paper && typeof paper === 'object' && typeof paper.title === 'string' && paper.title.trim())
      .map((paper) => analyzePaperAbstract(paper, context));

    if (!analyses.length) throw new AppError('The selected papers could not be read for analysis.', 400);

    res.status(200).json({
      success: true,
      analyses,
      note: 'Fields are extracted from each paper\'s retrieved abstract and metadata. Anything not present is reported as unavailable rather than inferred.'
    });
  } catch (error) { next(error); }
};

/** POST /api/research-papers/save */
export const savePaper = async (req, res, next) => {
  try {
    const allowed = [
      'projectId', 'externalId', 'externalIds', 'title', 'authors', 'publicationYear', 'journal', 'conference',
      'abstract', 'doi', 'source', 'paperUrl', 'pdfUrl', 'citationCount', 'keywords',
      'researchType', 'openAccess', 'relevanceScore', 'scoreBreakdown',
      'relevanceExplanation', 'projectBenefits'
    ];
    const payload = Object.fromEntries(
      Object.entries(req.body || {}).filter(([key]) => allowed.includes(key))
    );

    if (typeof payload.title !== 'string' || !payload.title.trim()) {
      throw new AppError('A paper title is required.', 400);
    }
    payload.title = payload.title.trim().slice(0, 500);
    if (payload.abstract !== undefined) payload.abstract = cleanAbstract(payload.abstract);
    if (payload.externalId !== undefined) payload.externalId = typeof payload.externalId === 'string' ? payload.externalId.trim().slice(0, 255) : null;
    if (payload.authors !== undefined) payload.authors = cleanAuthors(payload.authors);
    if (payload.keywords !== undefined) payload.keywords = cleanTerms(payload.keywords);
    for (const field of ['journal', 'conference']) {
      if (payload[field] !== undefined) payload[field] = typeof payload[field] === 'string' ? payload[field].trim().slice(0, 300) : '';
    }
    if (payload.source !== undefined) payload.source = typeof payload.source === 'string' ? payload.source.trim().slice(0, 100) : '';
    if (payload.relevanceExplanation !== undefined) payload.relevanceExplanation = typeof payload.relevanceExplanation === 'string'
      ? payload.relevanceExplanation.trim().slice(0, 1500) : '';
    if (payload.projectBenefits !== undefined) payload.projectBenefits = cleanTerms(payload.projectBenefits, 3, 200);

    if (payload.externalIds !== undefined) {
      if (!payload.externalIds || Array.isArray(payload.externalIds) || typeof payload.externalIds !== 'object') {
        throw new AppError('Paper identifiers must be an object.', 400);
      }
      payload.externalIds = Object.fromEntries(Object.entries(payload.externalIds)
        .filter(([key, value]) => typeof key === 'string' && key.length <= 50 && typeof value === 'string')
        .map(([key, value]) => [key, value.trim().slice(0, 200)])
        .filter(([, value]) => value));
    }

    if (payload.doi) payload.doi = normalizeDoi(payload.doi);
    for (const field of ['paperUrl', 'pdfUrl']) {
      if (payload[field]) {
        const safe = safeUrl(payload[field]);
        if (!safe) throw new AppError('Paper links must be valid HTTP(S) URLs.', 400);
        payload[field] = safe;
      }
    }

    // openAccess is tri-state; anything that is not an explicit boolean is
    // stored as null (unknown) rather than coerced to false.
    if (typeof payload.openAccess !== 'boolean') payload.openAccess = null;

    // Verify project ownership when a projectId is supplied (spec 58 step 4),
    // so a paper cannot be filed against someone else's project.
    if (payload.projectId) {
      assertObjectId(payload.projectId, 'project reference');
      const owned = await ProjectIdea.exists({ _id: payload.projectId, userId: req.user._id });
      if (!owned) throw new AppError('That project was not found in your saved projects.', 404);
    } else {
      payload.projectId = null;
    }

    // Duplicate detection, scoped to this user: DOI, then externalId, then
    // normalized title (spec 57).
    let existing = null;
    if (payload.doi) {
      existing = await ResearchPaper.findOne({ userId: req.user._id, doi: payload.doi });
    }
    if (!existing && payload.externalId) {
      existing = await ResearchPaper.findOne({ userId: req.user._id, externalId: payload.externalId });
    }
    if (!existing) {
      const candidates = await ResearchPaper.find({ userId: req.user._id }).select('title').lean();
      const key = normalizeTitle(payload.title);
      const match = candidates.find((candidate) => normalizeTitle(candidate.title) === key);
      if (match) existing = await ResearchPaper.findOne({ _id: match._id, userId: req.user._id });
    }
    if (existing) {
      return res.status(200).json({ success: true, message: 'This paper is already in your saved list.', paper: existing });
    }

    const paper = await ResearchPaper.create({ ...payload, userId: req.user._id });
    res.status(201).json({ success: true, message: 'Paper saved.', paper });
  } catch (error) { next(error); }
};

/** GET /api/research-papers/saved?projectId=... */
export const getSavedPapers = async (req, res, next) => {
  try {
    const filter = { userId: req.user._id };
    if (req.query.projectId) filter.projectId = assertObjectId(req.query.projectId, 'project reference');
    const papers = await ResearchPaper.find(filter).sort({ createdAt: -1 }).limit(500);
    res.status(200).json({ success: true, papers });
  } catch (error) { next(error); }
};

/** GET /api/research-papers/:id */
export const getSavedPaperById = async (req, res, next) => {
  try {
    assertObjectId(req.params.id, 'paper reference');
    const paper = await ResearchPaper.findOne({ _id: req.params.id, userId: req.user._id });
    if (!paper) throw new AppError('Saved paper not found.', 404);
    res.status(200).json({ success: true, paper });
  } catch (error) { next(error); }
};

/** DELETE /api/research-papers/:id */
export const deleteSavedPaper = async (req, res, next) => {
  try {
    assertObjectId(req.params.id, 'paper reference');
    const paper = await ResearchPaper.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!paper) throw new AppError('Saved paper not found.', 404);
    res.status(200).json({ success: true, message: 'Paper removed from your saved list.' });
  } catch (error) { next(error); }
};
