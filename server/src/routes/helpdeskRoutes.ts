import { Router } from 'express';
import { getDashboardSummaryController } from '../controllers/helpdeskController.ts';
import { requireAuthWhenDbConfigured } from '../middleware/auth.ts';
import activityRoutes from './activityRoutes.ts';
import assetRoutes from './assetRoutes.ts';
import employeeRoutes from './employeeRoutes.ts';
import notificationRoutes from './notificationRoutes.ts';
import reportRoutes from './reportRoutes.ts';
import slaRoutes from './slaRoutes.ts';
import technicianRoutes from './technicianRoutes.ts';
import ticketRoutes from './ticketRoutes.ts';

const router = Router();

router.use(
  [
    '/dashboard',
    '/tickets',
    '/assets',
    '/employees',
    '/departments',
    '/technicians',
    '/sla',
    '/notifications',
    '/reports',
    '/activity',
  ],
  requireAuthWhenDbConfigured
);

router.get('/dashboard/summary', getDashboardSummaryController);
router.use(ticketRoutes);
router.use(assetRoutes);
router.use(employeeRoutes);
router.use(technicianRoutes);
router.use(slaRoutes);
router.use(notificationRoutes);
router.use(reportRoutes);
router.use(activityRoutes);

export default router;
