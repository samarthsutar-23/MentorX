import { Router } from 'express';
import { generateProjectIdeas, getSavedIdeas, saveProjectIdea, generateProblemStatement } from '../controllers/aiController.js';
import { analyzeFeasibility } from '../controllers/feasibilityController.js';
import { protect } from '../middleware/authMiddleware.js';
import { aiRateLimit } from '../middleware/rateLimitMiddleware.js';
import { generateTechnologyStack, getTechnologyRecommendations, saveTechnologyRecommendation, deleteTechnologyRecommendation } from '../controllers/technologyController.js';

const router = Router();
router.use(protect);
router.post('/project-ideas', aiRateLimit, generateProjectIdeas);
router.get('/project-ideas/saved', getSavedIdeas);
router.post('/project-ideas/save', saveProjectIdea);
router.post('/problem-statement', aiRateLimit, generateProblemStatement);
router.post('/feasibility', aiRateLimit, analyzeFeasibility);
router.post('/technology-stack', aiRateLimit, generateTechnologyStack);
router.get('/technology-stack', getTechnologyRecommendations);
router.post('/technology-stack/:id/save', saveTechnologyRecommendation);
router.delete('/technology-stack/:id', deleteTechnologyRecommendation);
export default router;
