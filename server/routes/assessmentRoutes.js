import { Router } from 'express';
import { getAssessmentCatalog, getAssessmentResults, submitAssessment } from '../controllers/assessmentController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();
router.use(protect);
router.get('/catalog', getAssessmentCatalog);
router.get('/results', getAssessmentResults);
router.post('/results', submitAssessment);

export default router;
