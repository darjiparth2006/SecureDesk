import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import {
  getUnreadNotificationCount,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  scanAndNotifySlaAlerts,
} from '../services/notificationService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';

export const notificationsQuerySchema = z.object({
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

function toActor(req: AuthenticatedRequest) {
  return {
    id: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    roleCode: req.authUser!.roleCode,
  };
}

export async function listNotificationsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = (
      req as Request & {
        validatedQuery?: z.infer<typeof notificationsQuerySchema>;
      }
    ).validatedQuery ?? { unreadOnly: false };
    const result = await listUserNotifications(toActor(req as AuthenticatedRequest), query);
    sendSuccess(
      res,
      { items: result.items, unreadCount: result.unreadCount },
      200,
      { pagination: result.pagination }
    );
  } catch (error) {
    next(error);
  }
}

export async function getUnreadCountController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getUnreadNotificationCount(toActor(req));
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function markNotificationReadController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await markNotificationRead(toActor(req), String(req.params.id));
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function markAllNotificationsReadController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await markAllNotificationsRead(toActor(req));
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function scanSlaAlertsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await scanAndNotifySlaAlerts(toActor(req));
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}
