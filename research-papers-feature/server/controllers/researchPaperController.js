import ResearchPaper from '../models/ResearchPaper.js';
import AppError from '../utils/AppError.js';
import {
  validateResearchRequest,
  resolveProjectContext,
  recommendPapers,
  analyzePaperAbstract
} from '../services/researchPaperService.js';

// POST /api/ai/research-papers
export const getResearchPaperRecommendations = async (req, res, next) => {
  try {
    const { projectId, manual, filters } = validateResearchRequest(req.body);
    const project = await resolveProjectContext({ projectId, manual, userId: req.user._id });
    if (filters.domainOverride) project.domain = filters.domainOverride; // Domain filter narrows/broadens the search focus without altering the saved project.

    const { papers, totalCandidatesFound, queriesUsed } = await recommendPapers(project, filters);

    res.status(200).json({
      success: true,
      project: { title: project.title, domain: project.domain || project.researchArea || '' },
      papers,
      meta: {
        relevanceScoreNote: 'Relevance scores are an AI-based relevance estimate, not a scientifically exact measurement.',
        totalCandidatesFound,
        queriesUsed
      }
    });
  } catch (error) { next(error); }
};

// POST /api/ai/research-papers/analyze
// Body: { papers: [...paper objects previously returned by the recommend endpoint], project: {...} }
// Used by both "Generate Literature Review Summary" and "Compare Papers" on the frontend.
export const analyzeResearchPapers = async (req, res, next) => {
  try {
    const { papers, project } = req.body;
    if (!Array.isArray(papers) || !papers.length) throw new AppError('Select at least one paper to analyze.', 400);
    if (papers.length > 20) throw new AppError('You can analyze at most 20 papers at a time.', 400);
    if (!project || typeof project !== 'object') throw new AppError('Project context is required to explain relevance.', 400);

    const analyses = papers.map((paper) => analyzePaperAbstract(paper, project));
    res.status(200).json({ success: true, analyses });
  } catch (error) { next(error); }
};

// POST /api/research-papers/save
export const savePaper = async (req, res, next) => {
  try {
    const allowed = ['projectId', 'title', 'authors', 'publicationYear', 'journal', 'conference', 'abstract', 'doi', 'source', 'paperUrl', 'pdfUrl', 'citationCount', 'keywords', 'relevanceScore', 'relevanceExplanation', 'projectBenefits'];
    const payload = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    if (!payload.title) throw new AppError('A paper title is required to save a paper.', 400);

    const existing = payload.doi
      ? await ResearchPaper.findOne({ userId: req.user._id, doi: payload.doi })
      : await ResearchPaper.findOne({ userId: req.user._id, title: payload.title });
    if (existing) return res.status(200).json({ success: true, message: 'This paper is already saved.', paper: existing });

    const paper = await ResearchPaper.create({ ...payload, userId: req.user._id });
    res.status(201).json({ success: true, message: 'Paper saved to your account.', paper });
  } catch (error) { next(error); }
};

// GET /api/research-papers/saved
export const getSavedPapers = async (req, res, next) => {
  try {
    const filter = { userId: req.user._id };
    if (req.query.projectId) filter.projectId = req.query.projectId;
    const papers = await ResearchPaper.find(filter).sort({ createdAt: -1 });
    res.status(200).json({ success: true, papers });
  } catch (error) { next(error); }
};

// GET /api/research-papers/:id
export const getSavedPaperById = async (req, res, next) => {
  try {
    const paper = await ResearchPaper.findOne({ _id: req.params.id, userId: req.user._id });
    if (!paper) throw new AppError('Saved paper not found.', 404);
    res.status(200).json({ success: true, paper });
  } catch (error) { next(error); }
};

// DELETE /api/research-papers/:id
export const deleteSavedPaper = async (req, res, next) => {
  try {
    const paper = await ResearchPaper.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!paper) throw new AppError('Saved paper not found.', 404);
    res.status(200).json({ success: true, message: 'Paper removed from your saved list.' });
  } catch (error) { next(error); }
};
