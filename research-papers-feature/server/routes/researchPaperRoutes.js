import { Router } from 'express';
import { savePaper, getSavedPapers, getSavedPaperById, deleteSavedPaper } from '../controllers/researchPaperController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();
router.use(protect);
router.post('/save', savePaper);
router.get('/saved', getSavedPapers);
router.get('/:id', getSavedPaperById);
router.delete('/:id', deleteSavedPaper);
export default router;
