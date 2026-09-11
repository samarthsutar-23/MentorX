import FeasibilityAnalysis from '../models/FeasibilityAnalysis.js';
import Project from '../models/Project.js';
import AppError from '../utils/AppError.js';
import { generateFeasibilityAnalysis, validateFeasibilityRequest } from '../services/aiService.js';

const findOwnedProject = async (projectId, userId) => {
  const project = await Project.findOne({ _id: projectId, owner: userId });
  if (!project) throw new AppError('Project not found or you do not have access to it.', 404);
  return project;
};

const validateAnalysisId = (id) => {
  if (!/^[a-f\d]{24}$/i.test(id || '')) throw new AppError('Invalid feasibility analysis identifier.', 400);
};

const analysisFields = ['overallFeasibility', 'technicalFeasibility', 'skillFeasibility', 'timeFeasibility', 'financialFeasibility', 'dataFeasibility', 'resourceFeasibility', 'teamFeasibility', 'scalabilityFeasibility', 'commercialFeasibility', 'skillGaps', 'majorRisks', 'mvpRecommendation', 'finalRecommendation', 'personalizedRecommendations'];

const saveAnalysis = async ({ analysis, project, userId, inputSnapshot }) => FeasibilityAnalysis.create({
  ...Object.fromEntries(analysisFields.map((field) => [field, analysis[field]])),
  userId,
  projectId: project._id,
  projectTitle: project.title,
  inputSnapshot
});

export const analyzeFeasibility = async (req, res, next) => {
  try {
    const requirements = validateFeasibilityRequest(req.body);
    const project = await findOwnedProject(requirements.projectId, req.user._id);
    const analysis = await generateFeasibilityAnalysis({ profile: req.user.toSafeObject(), project, requirements });
    const savedAnalysis = requirements.save ? await saveAnalysis({ analysis, project, userId: req.user._id, inputSnapshot: requirements }) : null;
    res.status(200).json({ success: true, analysis, ...(savedAnalysis && { savedAnalysis }) });
  } catch (error) { next(error); }
};

export const createFeasibilityAnalysis = async (req, res, next) => {
  try {
    const requirements = validateFeasibilityRequest(req.body);
    const project = await findOwnedProject(requirements.projectId, req.user._id);
    const analysis = await generateFeasibilityAnalysis({ profile: req.user.toSafeObject(), project, requirements });
    const savedAnalysis = await saveAnalysis({ analysis, project, userId: req.user._id, inputSnapshot: requirements });
    res.status(201).json({ success: true, message: 'Feasibility analysis saved.', analysis: savedAnalysis });
  } catch (error) { next(error); }
};

export const getFeasibilityAnalyses = async (req, res, next) => {
  try {
    const analyses = await FeasibilityAnalysis.find({ userId: req.user._id }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, analyses });
  } catch (error) { next(error); }
};

export const getFeasibilityAnalysis = async (req, res, next) => {
  try {
    validateAnalysisId(req.params.id);
    const analysis = await FeasibilityAnalysis.findOne({ _id: req.params.id, userId: req.user._id });
    if (!analysis) throw new AppError('Feasibility analysis not found.', 404);
    res.status(200).json({ success: true, analysis });
  } catch (error) { next(error); }
};

export const deleteFeasibilityAnalysis = async (req, res, next) => {
  try {
    validateAnalysisId(req.params.id);
    const analysis = await FeasibilityAnalysis.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!analysis) throw new AppError('Feasibility analysis not found.', 404);
    res.status(200).json({ success: true, message: 'Feasibility analysis deleted.' });
  } catch (error) { next(error); }
};
