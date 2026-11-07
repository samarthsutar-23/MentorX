import { Router } from 'express';

import { protect } from '../middleware/authMiddleware.js';

import {
  analyzeRoles,
  assignRole,
  generateRoles,
  getRoleWorkspace,
  removeRoleAssignment,
  updateRecommendationStatus
} from '../controllers/roleRecommendationController.js';

const router = Router();

router.use(protect);

router.get('/:projectId', getRoleWorkspace);

router.post('/:projectId/roles/generate', generateRoles);

router.post('/:projectId/analyze', analyzeRoles);

router.post('/:projectId/assignments', assignRole);

router.patch(
  '/recommendations/:recommendationId/status',
  updateRecommendationStatus
);

router.delete(
  '/assignments/:assignmentId',
  removeRoleAssignment
);

export default router;