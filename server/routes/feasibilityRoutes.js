import { Router } from 'express';
import { createFeasibilityAnalysis, deleteFeasibilityAnalysis, getFeasibilityAnalyses, getFeasibilityAnalysis } from '../controllers/feasibilityController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();
router.use(protect);
router.route('/').get(getFeasibilityAnalyses).post(createFeasibilityAnalysis);
router.route('/:id').get(getFeasibilityAnalysis).delete(deleteFeasibilityAnalysis);
export default router;
