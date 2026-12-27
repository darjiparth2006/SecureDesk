import { Router } from 'express';
import {
  getSlaSummaryController,
  listSlaConfigsController,
  upsertSlaBodySchema,
  upsertSlaConfigController,
} from '../controllers/slaController.ts';
import { requireRole } from '../middleware/auth.ts';
import { validateBody } from '../middleware/validate.ts';

const router = Router();

router.get('/sla/configurations', listSlaConfigsController);
router.get('/sla/summary', requireRole('ADMIN', 'TECHNICIAN'), getSlaSummaryController);
router.put(
  '/sla/configurations/:priority',
  requireRole('ADMIN'),
  validateBody(upsertSlaBodySchema),
  upsertSlaConfigController
);

export default router;
