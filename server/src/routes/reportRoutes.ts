import { Router } from 'express';
import {
  exportReportsController,
  getReportsOverviewController,
  reportsExportQuerySchema,
  reportsOverviewQuerySchema,
} from '../controllers/reportController.ts';
import { requireRole } from '../middleware/auth.ts';
import { validateQuery } from '../middleware/validate.ts';

const router = Router();

router.get(
  '/reports/overview',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateQuery(reportsOverviewQuerySchema),
  getReportsOverviewController
);

router.get(
  '/reports/export',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateQuery(reportsExportQuerySchema),
  exportReportsController
);

export default router;
