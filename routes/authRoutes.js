// server.js mounts this router at /api/auth to map account actions and limit login attempts.
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { register, login, logout, profile } from '../controllers/authController.js';
import { requireUser } from '../middleware/authMiddleware.js';
import { credentials, nameRule, validate } from '../middleware/validationMiddleware.js';

const router = Router();
const limit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, skipSuccessfulRequests: true,
  message: { error: 'Too many attempts. Try again in 15 minutes.' }
});
router.post('/register', limit, nameRule, credentials, validate, register);
router.post('/login', limit, credentials, validate, login);
router.post('/logout', logout);
router.get('/profile', requireUser, profile);
export default router;
