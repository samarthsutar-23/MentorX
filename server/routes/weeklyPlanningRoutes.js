import { Router } from 'express';

import { protect } from '../middleware/authMiddleware.js';
import { aiRateLimit } from '../middleware/rateLimitMiddleware.js';

import {
  approveWeeklyPlan,
  generateWeeklyPlan,
  getWeeklyPlan,
  updateScheduledTask
} from '../controllers/weeklyPlanningController.js';

const router = Router();

router.use(protect);

router.get(
  '/project/:projectId',
  getWeeklyPlan
);

router.post(
  '/generate',
  aiRateLimit,
  generateWeeklyPlan
);

router.patch(
  '/:planId/tasks/:scheduledTaskId',
  updateScheduledTask
);

router.post(
  '/:planId/approve',
  approveWeeklyPlan
);

export default router;