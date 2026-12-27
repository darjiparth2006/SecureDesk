import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  getDashboardSummary,
  listActivityLogs,
  listAssets,
  listEmployees,
  listTechnicians,
  listTickets,
} from '../services/helpdeskService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';

export const ticketsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z
    .enum(['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'PENDING', 'WAITING', 'RESOLVED', 'CLOSED'])
    .optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const assetsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  deviceType: z
    .enum([
      'LAPTOP',
      'DESKTOP',
      'MONITOR',
      'KEYBOARD',
      'MOUSE',
      'PRINTER',
      'NETWORK',
      'NETWORK_DEVICE',
      'MOBILE',
      'SERVER',
      'SOFTWARE_LICENSE',
      'PERIPHERAL',
      'OTHER',
    ])
    .optional(),
  status: z.enum(['AVAILABLE', 'ASSIGNED', 'UNDER_MAINTENANCE', 'RETIRED']).optional(),
  warrantyStatus: z.enum(['ACTIVE', 'EXPIRING_SOON', 'EXPIRED']).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const employeesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  department: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const activityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

type QueryRequest<T> = Request & { validatedQuery?: T };

export async function getDashboardSummaryController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getDashboardSummary();
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function getTicketsController(
  req: QueryRequest<z.infer<typeof ticketsQuerySchema>>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await listTickets(req.validatedQuery ?? {});
    sendSuccess(res, result.items, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getAssetsController(
  req: QueryRequest<z.infer<typeof assetsQuerySchema>>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await listAssets(req.validatedQuery ?? {});
    sendSuccess(res, result.items, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getEmployeesController(
  req: QueryRequest<z.infer<typeof employeesQuerySchema>>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await listEmployees(req.validatedQuery ?? {});
    sendSuccess(res, result.items, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getTechniciansController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await listTechnicians();
    sendSuccess(res, data, 200, { count: data.length });
  } catch (error) {
    next(error);
  }
}

export async function getActivityController(
  req: QueryRequest<z.infer<typeof activityQuerySchema>>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await listActivityLogs(req.validatedQuery ?? {});
    sendSuccess(res, result.items, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}
