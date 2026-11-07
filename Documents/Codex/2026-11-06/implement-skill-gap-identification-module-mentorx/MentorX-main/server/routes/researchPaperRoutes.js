// ---------------------------------------------------------------------------
// researchPaperRoutes.js
//
// Every endpoint for this module lives here, so integration requires exactly
// one line in server.js and no edits to aiRoutes.js.
//
// Mounted at /api/research-papers:
//   POST   /recommend        generate recommendations
//   POST   /analyze          literature review summary + paper comparison
//   POST   /save             save a paper
//   GET    /saved            list the user's saved papers
//   GET    /:id              read one saved paper
//   DELETE /:id              remove one saved paper
//
// router.use(protect) applies the existing JWT middleware to all of the above,
// so no route in this module is publicly reachable.
// ---------------------------------------------------------------------------

import { Router } from 'express';
import {
  getRecommendations,
  analyzePapers,
  savePaper,
  getSavedPapers,
  getSavedPaperById,
  deleteSavedPaper
} from '../controllers/researchPaperController.js';
import { protect } from '../middleware/authMiddleware.js';
import {
  researchSearchRateLimit,
  researchAnalyzeRateLimit,
  researchWriteRateLimit
} from '../middleware/researchRateLimit.js';

const router = Router();

router.use(protect);

router.post('/recommend', researchSearchRateLimit, getRecommendations);
router.post('/analyze', researchAnalyzeRateLimit, analyzePapers);
router.post('/save', researchWriteRateLimit, savePaper);
router.get('/saved', getSavedPapers);

// Declared after /saved so the literal path is never captured by :id.
router.get('/:id', getSavedPaperById);
router.delete('/:id', researchWriteRateLimit, deleteSavedPaper);

export default router;
