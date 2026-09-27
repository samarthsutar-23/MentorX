import { Router } from 'express';
import { deleteFeasibilityAnalysis, getFeasibilityAnalyses, getFeasibilityAnalysis, saveFeasibilityAnalysis } from '../controllers/feasibilityController.js';
import { protect } from '../middleware/authMiddleware.js';
import { aiRateLimit } from '../middleware/rateLimitMiddleware.js';

const router = Router();
router.use(protect);
router.route('/').get(getFeasibilityAnalyses).post(aiRateLimit, saveFeasibilityAnalysis);
router.route('/:id').get(getFeasibilityAnalysis).delete(deleteFeasibilityAnalysis);
export default router;
