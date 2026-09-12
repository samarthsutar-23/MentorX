import ProjectIdea from '../models/ProjectIdea.js';
import { generatePersonalizedIdeas, validateIdeaRequest } from '../services/aiService.js';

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
