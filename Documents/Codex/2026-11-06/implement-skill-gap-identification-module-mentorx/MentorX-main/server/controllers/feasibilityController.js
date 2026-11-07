import mongoose from 'mongoose';
import ProjectIdea from '../models/ProjectIdea.js';
import FeasibilityAnalysis from '../models/FeasibilityAnalysis.js';
import AppError from '../utils/AppError.js';
import { generateFeasibilityWithGemini, validateFeasibilityInput } from '../services/feasibilityService.js';

const buildProjectSnapshot = async (input, userId) => {
  if (input.savedIdeaId) {
    if (!mongoose.isValidObjectId(input.savedIdeaId)) throw new AppError('The selected saved idea ID is invalid.', 400);
    const idea = await ProjectIdea.findOne({ _id: input.savedIdeaId, userId });
    if (!idea) throw new AppError('The selected saved idea was not found.', 404);
    return {
      savedIdeaId: idea._id,
      snapshot: {
        source: 'saved-idea', title: idea.title, description: idea.description,
        techStack: idea.technologyStack || [], domain: idea.domain || '', projectType: '',
        objective: idea.expectedOutcome || '', requiredSkills: idea.requiredSkills || [],
        keyFeatures: idea.keyFeatures || [], constraints: input.constraints
      }
    };
  }
  return { savedIdeaId: null, snapshot: { source: 'manual', ...input.manualProject, constraints: input.constraints } };
};

const produceAnalysis = async (req) => {
  const input = validateFeasibilityInput(req.body);
  const { savedIdeaId, snapshot } = await buildProjectSnapshot(input, req.user._id);
  const analysis = await generateFeasibilityWithGemini({ profile: req.user.toSafeObject(), projectSnapshot: snapshot });
  return { savedIdeaId, snapshot, analysis };
};

export const analyzeFeasibility = async (req, res, next) => {
  try { const { snapshot, analysis } = await produceAnalysis(req); res.status(200).json({ success: true, project: snapshot, analysis }); } catch (error) { next(error); }
};

export const saveFeasibilityAnalysis = async (req, res, next) => {
  try {
    const { savedIdeaId, snapshot, analysis } = await produceAnalysis(req);
    const savedAnalysis = await FeasibilityAnalysis.create({ userId: req.user._id, savedIdeaId, projectSnapshot: snapshot, ...analysis });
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
