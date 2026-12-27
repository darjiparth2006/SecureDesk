import { Router } from 'express';
import {
  getUnreadCountController,
  listNotificationsController,
  markAllNotificationsReadController,
  markNotificationReadController,
  notificationsQuerySchema,
  scanSlaAlertsController,
} from '../controllers/notificationController.ts';
import { requireRole } from '../middleware/auth.ts';
import { validateQuery, validateUuidParam } from '../middleware/validate.ts';

const router = Router();

router.get('/notifications', validateQuery(notificationsQuerySchema), listNotificationsController);
router.get('/notifications/unread-count', getUnreadCountController);
router.patch('/notifications/read-all', markAllNotificationsReadController);
router.patch('/notifications/:id/read', validateUuidParam('id'), markNotificationReadController);
router.post(
  '/notifications/scan-sla',
  requireRole('ADMIN', 'TECHNICIAN'),
  scanSlaAlertsController
);

export default router;
