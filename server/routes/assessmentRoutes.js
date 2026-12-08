import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { assessmentRateLimit } from '../middleware/assessmentRateLimit.js';
import { answerAdaptiveQuiz, createAssessment, executeAssessmentCode, getAssessments, getOneAssessment, getVerifiedSkills, nextAdaptiveQuizQuestion, retryAggregation, revealPrediction, submit } from '../controllers/assessmentController.js';

const router = Router();
router.use(protect);
router.get('/', getAssessments);
router.post('/', assessmentRateLimit('generation', 4), createAssessment);
router.post('/execute', assessmentRateLimit('execution', 20), executeAssessmentCode);
router.get('/verified-skills', getVerifiedSkills);
router.post('/cycles/:cycleId/aggregation/retry', assessmentRateLimit('aggregation_retry', 10), retryAggregation);
router.post('/:id/quiz/answer', assessmentRateLimit('quiz_progress', 50), answerAdaptiveQuiz);
router.post('/:id/quiz/next', assessmentRateLimit('quiz_progress', 50), nextAdaptiveQuizQuestion);
router.get('/:id', getOneAssessment);
router.post('/:id/prediction/reveal', assessmentRateLimit('prediction_reveal', 6), revealPrediction);
router.post('/:id/submit', assessmentRateLimit('submission', 6), submit);
export default router;
