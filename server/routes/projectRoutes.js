import { Router } from 'express';
import { createProject, exploreProjects, getMyProjects } from '../controllers/projectController.js';
import { protect } from '../middleware/authMiddleware.js';
import { createMilestone, createTask, deleteMilestone, deleteTask, getProjectProgress, updateMilestone, updateProjectPhases, updateTask } from '../controllers/projectProgressController.js';

const router = Router();
router.use(protect);
router.get('/explore', exploreProjects);
router.get('/:projectId/progress', getProjectProgress);
router.patch('/:projectId/phases', updateProjectPhases);
router.post('/:projectId/tasks', createTask);
router.patch('/:projectId/tasks/:taskId', updateTask);
router.delete('/:projectId/tasks/:taskId', deleteTask);
router.post('/:projectId/milestones', createMilestone);
router.patch('/:projectId/milestones/:milestoneId', updateMilestone);
router.delete('/:projectId/milestones/:milestoneId', deleteMilestone);
router.route('/').get(getMyProjects).post(createProject);
export default router;
