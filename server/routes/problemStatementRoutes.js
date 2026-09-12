import { Router } from 'express';
import { generateProblemStatement } from '../controllers/problemStatementController.js';
import { protect } from '../middleware/authMiddleware.js';
import { aiRateLimit } from '../middleware/rateLimitMiddleware.js';

const router = Router();

router.use(protect);
router.post('/generate', aiRateLimit, generateProblemStatement);

export default router;
