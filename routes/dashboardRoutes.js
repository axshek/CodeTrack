// server.js mounts these read-only reports at /api/dashboard behind the same identity check.
import { Router } from 'express';
import { requireUser } from '../middleware/authMiddleware.js';
import * as reports from '../controllers/dashboardController.js';

const router = Router();
router.use(requireUser);
router.get('/stats', reports.stats);
router.get('/activity', reports.activity);
router.get('/topics', reports.topics);
router.get('/revisions', reports.revisions);
export default router;
