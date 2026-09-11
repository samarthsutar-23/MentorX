import { Router } from 'express';
import { generateProjectIdeas, getSavedIdeas, saveProjectIdea } from '../controllers/aiController.js';
import { analyzeFeasibility } from '../controllers/feasibilityController.js';
import { protect } from '../middleware/authMiddleware.js';
import { aiRateLimit } from '../middleware/rateLimitMiddleware.js';

const router = Router();
router.use(protect);
router.post('/project-ideas', aiRateLimit, generateProjectIdeas);
router.post('/feasibility', aiRateLimit, analyzeFeasibility);
router.get('/project-ideas/saved', getSavedIdeas);
router.post('/project-ideas/save', saveProjectIdea);
export default router;
