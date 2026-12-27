import type { ActivityAction } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { exportAuditLogs, listAuditLogs } from '../services/activityService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';

const activityActionEnum = z.enum([
  'USER_LOGIN',
  'USER_LOGOUT',
  'USER_CREATED',
  'USER_UPDATED',
  'TICKET_CREATED',
  'TICKET_ASSIGNED',
  'STATUS_CHANGED',
  'COMMENT_ADDED',
  'ATTACHMENT_UPLOADED',
  'ASSET_REGISTERED',
  'ASSET_UPDATED',
  'ASSET_ASSIGNED',
  'ASSET_RETURNED',
  'SETTINGS_UPDATED',
]);

export const auditLogsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  action: activityActionEnum.optional(),
  entityType: z.string().trim().max(60).optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const auditLogsExportSchema = auditLogsQuerySchema
  .omit({ page: true, limit: true })
  .extend({
    format: z.enum(['csv', 'json']).default('csv'),
  });

export async function listAuditLogsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = req as AuthenticatedRequest;
    const query =
      (req as Request & { validatedQuery?: z.infer<typeof auditLogsQuerySchema> })
        .validatedQuery ?? {};
    const result = await listAuditLogs(authReq.authUser!.organizationId, {
      ...query,
      action: query.action as ActivityAction | undefined,
    });
    sendSuccess(res, result.items, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function exportAuditLogsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = req as AuthenticatedRequest;
    const query = (
      req as Request & { validatedQuery?: z.infer<typeof auditLogsExportSchema> }
    ).validatedQuery ?? { format: 'csv' };
    const { format, ...filters } = query;
    const exported = await exportAuditLogs(
      authReq.authUser!.organizationId,
      { ...filters, action: filters.action as ActivityAction | undefined },
      format
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', exported.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
    res.status(200).send(exported.body);
  } catch (error) {
    next(error);
  }
}
