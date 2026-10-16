import { Router } from 'express';
import { createProject, exploreProjects, getMyProjects } from '../controllers/projectController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();
router.use(protect);
router.get('/explore', exploreProjects);
router.route('/').get(getMyProjects).post(createProject);
export default router;
