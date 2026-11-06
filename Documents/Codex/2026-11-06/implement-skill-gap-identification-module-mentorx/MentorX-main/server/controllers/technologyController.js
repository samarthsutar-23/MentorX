import mongoose from 'mongoose';
import ProjectIdea from '../models/ProjectIdea.js';
import TechnologyRecommendation from '../models/TechnologyRecommendation.js';
import AppError from '../utils/AppError.js';
import { generateTechnologyRecommendation, validateTechnologyInput } from '../services/technologyRecommendationService.js';

export const generateTechnologyStack = async (req, res, next) => {
  try {
    let input = req.body || {};
    let savedIdeaId = null;
    if (input.savedIdeaId) {
      if (!mongoose.isValidObjectId(input.savedIdeaId)) throw new AppError('The selected saved idea is invalid.', 400);
      const idea = await ProjectIdea.findOne({ _id: input.savedIdeaId, userId: req.user._id });
      if (!idea) throw new AppError('The selected saved idea could not be found.', 404);
      savedIdeaId = idea._id;
      input = { ...input, projectTitle: input.projectTitle || idea.title, projectDescription: input.projectDescription || idea.description, problemStatement: input.problemStatement || idea.problem, domain: input.domain || idea.domain, projectType: input.projectType || 'Web Application', mainFeatures: input.mainFeatures || (idea.keyFeatures || []).join(', '), skills: input.skills || (idea.requiredSkills || []).join(', '), preferredTechnologies: input.preferredTechnologies || (idea.technologyStack || []).join(', '), teamSize: input.teamSize || idea.recommendedTeamSize || 'Individual', availableTime: input.availableTime || idea.estimatedDuration || '', budget: input.budget || idea.estimatedBudget || '' };
    }
    const cleanInput = validateTechnologyInput(input);
    const recommendation = await generateTechnologyRecommendation(cleanInput);
    const saved = await TechnologyRecommendation.create({ userId: req.user._id, savedIdeaId, inputData: cleanInput, recommendation, isSaved: false, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) });
    res.status(201).json({ success: true, recommendation: { _id: saved._id, createdAt: saved.createdAt, ...recommendation } });
  } catch (error) { next(error); }
};

export const getTechnologyRecommendations = async (req, res, next) => {
  try { const recommendations = await TechnologyRecommendation.find({ userId: req.user._id, isSaved: true }).sort({ createdAt: -1 }).limit(30); res.json({ success: true, recommendations }); } catch (error) { next(error); }
};

export const saveTechnologyRecommendation = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('The recommendation ID is invalid.', 400);
    const saved = await TechnologyRecommendation.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, { $set: { isSaved: true, expiresAt: null } }, { new: true });
    if (!saved) throw new AppError('The recommendation could not be found.', 404);
    res.json({ success: true, message: 'Recommendation saved.', recommendation: saved });
  } catch (error) { next(error); }
};

export const deleteTechnologyRecommendation = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('The recommendation ID is invalid.', 400);
    const deleted = await TechnologyRecommendation.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!deleted) throw new AppError('The recommendation could not be found.', 404);
    res.json({ success: true, message: 'Recommendation deleted.' });
  } catch (error) { next(error); }
};
