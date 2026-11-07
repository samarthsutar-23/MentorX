import { Router } from 'express';
import { analyzeSkillGap, getProjectSkillGap, getSkillGapAnalysis, getSkillGapRecommendations, regenerateSkillGap, updateSkillGapSkills } from '../controllers/skillGapController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();
router.use(protect);
router.post('/analyze', analyzeSkillGap);
router.get('/project/:projectId', getProjectSkillGap);
router.get('/:analysisId/recommendations', getSkillGapRecommendations);
router.get('/:analysisId', getSkillGapAnalysis);
router.patch('/:analysisId/skills', updateSkillGapSkills);
router.post('/:analysisId/regenerate', regenerateSkillGap);
export default router;
