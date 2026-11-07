import { Router } from 'express';
import { getProfile, login, logout, register, updateProfile } from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';
const router = Router();
router.post('/register', register); router.post('/login', login); router.post('/logout', logout);
router.route('/profile').get(protect, getProfile).put(protect, updateProfile);
export default router;
