// server.js mounts this router at /api/problems. Check identity before IDs or bodies.
import { Router } from 'express';
import * as problems from '../controllers/problemController.js';
import { requireUser } from '../middleware/authMiddleware.js';
import { listRules, problemRules, idRule, validate } from '../middleware/validationMiddleware.js';

const router = Router();
router.use(requireUser);
router.get('/', listRules, problems.listProblems);
router.post('/', problemRules(), problems.createProblem);
router.use('/:id', idRule, validate, problems.loadProblem);
router.get('/:id', problems.getProblem);
router.patch('/:id', problemRules(true), problems.updateProblem);
router.delete('/:id', problems.deleteProblem);
export default router;
