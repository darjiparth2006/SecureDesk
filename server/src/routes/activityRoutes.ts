import { Router } from 'express';
import {
  auditLogsExportSchema,
  auditLogsQuerySchema,
  exportAuditLogsController,
  listAuditLogsController,
} from '../controllers/activityController.ts';
import { requireRole } from '../middleware/auth.ts';
import { validateQuery } from '../middleware/validate.ts';

const router = Router();

router.get(
  '/activity',
  requireRole('ADMIN'),
  validateQuery(auditLogsQuerySchema),
  listAuditLogsController
);

router.get(
  '/activity/export',
  requireRole('ADMIN'),
  validateQuery(auditLogsExportSchema),
  exportAuditLogsController
);

export default router;
