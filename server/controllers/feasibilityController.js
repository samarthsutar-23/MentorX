import mongoose from 'mongoose';
import Project from '../models/Project.js';
import FeasibilityAnalysis from '../models/FeasibilityAnalysis.js';
import AppError from '../utils/AppError.js';
import { generateFeasibilityWithGemini, validateFeasibilityInput } from '../services/feasibilityService.js';

const buildProjectSnapshot = async (input, userId) => {
  if (input.projectId) {
    if (!mongoose.isValidObjectId(input.projectId)) throw new AppError('The selected project ID is invalid.', 400);
    const project = await Project.findOne({ _id: input.projectId, owner: userId });
    if (!project) throw new AppError('The selected project was not found.', 404);
    return { projectId: project._id, snapshot: { source: 'saved-project', title: project.title, description: project.description, techStack: project.techStack || [], domain: '', projectType: '', objective: '', requiredSkills: [], keyFeatures: [], constraints: input.constraints } };
  }
  return { projectId: null, snapshot: { source: 'manual', ...input.manualProject, constraints: input.constraints } };
};

const produceAnalysis = async (req) => {
  const input = validateFeasibilityInput(req.body);
  const { projectId, snapshot } = await buildProjectSnapshot(input, req.user._id);
  const analysis = await generateFeasibilityWithGemini({ profile: req.user.toSafeObject(), projectSnapshot: snapshot });
  return { projectId, snapshot, analysis };
};

export const analyzeFeasibility = async (req, res, next) => {
  try { const { snapshot, analysis } = await produceAnalysis(req); res.status(200).json({ success: true, project: snapshot, analysis }); } catch (error) { next(error); }
};

export const saveFeasibilityAnalysis = async (req, res, next) => {
  try {
    const { projectId, snapshot, analysis } = await produceAnalysis(req);
    const savedAnalysis = await FeasibilityAnalysis.create({ userId: req.user._id, projectId, projectSnapshot: snapshot, ...analysis });
    res.status(201).json({ success: true, message: 'Feasibility analysis saved.', analysis: savedAnalysis });
  } catch (error) { next(error); }
};

const validId = (id) => { if (!mongoose.isValidObjectId(id)) throw new AppError('Invalid feasibility analysis ID.', 400); };
export const getFeasibilityAnalyses = async (req, res, next) => {
  try { const analyses = await FeasibilityAnalysis.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(100); res.status(200).json({ success: true, analyses }); } catch (error) { next(error); }
};
export const getFeasibilityAnalysis = async (req, res, next) => {
  try { validId(req.params.id); const analysis = await FeasibilityAnalysis.findOne({ _id: req.params.id, userId: req.user._id }); if (!analysis) throw new AppError('Feasibility analysis not found.', 404); res.status(200).json({ success: true, analysis }); } catch (error) { next(error); }
};
export const deleteFeasibilityAnalysis = async (req, res, next) => {
  try { validId(req.params.id); const analysis = await FeasibilityAnalysis.findOneAndDelete({ _id: req.params.id, userId: req.user._id }); if (!analysis) throw new AppError('Feasibility analysis not found.', 404); res.status(200).json({ success: true, message: 'Feasibility analysis deleted.' }); } catch (error) { next(error); }
};
