import type { TicketPriority } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import {
  getSlaComplianceSummary,
  listSlaConfigurations,
  upsertSlaConfiguration,
} from '../services/slaService.ts';
import { AppError, sendSuccess } from '../utils/apiResponse.ts';

export const slaPriorityParamSchema = z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);

export const upsertSlaBodySchema = z.object({
  firstResponseMinutes: z.number().int().min(1).max(43200),
  resolutionMinutes: z.number().int().min(5).max(86400),
  escalationMinutes: z.number().int().min(1).max(86400),
  isActive: z.boolean().default(true),
});

export async function listSlaConfigsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await listSlaConfigurations(req.authUser!.organizationId);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function getSlaSummaryController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getSlaComplianceSummary(req.authUser!.organizationId);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function upsertSlaConfigController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = req as AuthenticatedRequest;
    const rawPriority = String(req.params.priority ?? '').toUpperCase();
    const parsed = slaPriorityParamSchema.safeParse(rawPriority);
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Priority must be one of CRITICAL, HIGH, MEDIUM, or LOW.'
      );
    }

    const data = await upsertSlaConfiguration(
      {
        id: authReq.authUser!.id,
        organizationId: authReq.authUser!.organizationId,
        roleCode: authReq.authUser!.roleCode,
      },
      parsed.data as TicketPriority,
      req.body,
      req.ip
    );
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}
