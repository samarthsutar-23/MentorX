import ProjectIdea from '../models/ProjectIdea.js';
import mongoose from 'mongoose';
import { generatePersonalizedIdeas, validateIdeaRequest } from '../services/aiService.js';
import { validateProblemStatementRequest } from '../utils/validation.js';
import { generateProblemStatementWithGemini } from '../services/problemStatementService.js';

export const generateProjectIdeas = async (req, res, next) => {
  try {
    const requirements = validateIdeaRequest(req.body);
    const result = await generatePersonalizedIdeas({ profile: req.user.toSafeObject(), requirements });
    res.status(200).json({ success: true, ...result });
  } catch (error) { next(error); }
};

export const saveProjectIdea = async (req, res, next) => {
  try {
    const allowed = ['title','description','problem','solution','targetUsers','domain','technologyStack','requiredSkills','difficulty','estimatedDuration','estimatedBudget','recommendedTeamSize','keyFeatures','innovation','industryRelevance','commercialPotential','scalability','expectedOutcome','personalizedMatch','whyThisMatchesYou','potentialChallenges','recommendedImprovements','feasibility','buildRecommendation','developmentPlan','evaluation'];
    const idea = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    if (!idea.title || !idea.description || !idea.personalizedMatch) return res.status(400).json({ success: false, message: 'A complete generated idea is required.' });
    const savedIdea = await ProjectIdea.create({ ...idea, userId: req.user._id });
    res.status(201).json({ success: true, message: 'Idea saved to your account.', idea: savedIdea });
  } catch (error) { next(error); }
};

export const getSavedIdeas = async (req, res, next) => {
  try { const ideas = await ProjectIdea.find({ userId: req.user._id }).sort({ createdAt: -1 }); res.status(200).json({ success: true, ideas }); } catch (error) { next(error); }
};

export const generateProblemStatement = async (req, res, next) => {
  try {
    const project = validateProblemStatementRequest(req.body);
    if (project.projectIdeaId) {
      if (!mongoose.isValidObjectId(project.projectIdeaId)) return res.status(400).json({ success: false, message: 'The selected project idea ID is invalid.' });
      const idea = await ProjectIdea.findOne({ _id: project.projectIdeaId, userId: req.user._id });
      if (!idea) return res.status(404).json({ success: false, message: 'The selected project idea could not be found.' });
      project.savedIdeaContext = {
        technologyStack: idea.technologyStack || [], keyFeatures: idea.keyFeatures || [],
        requiredSkills: idea.requiredSkills || [], innovation: idea.innovation || '',
        potentialChallenges: idea.potentialChallenges || [], estimatedDuration: idea.estimatedDuration || '',
      };
    }
    const result = await generateProblemStatementWithGemini({ project });
    res.status(200).json({ success: true, result });
  } catch (error) { next(error); }
};
