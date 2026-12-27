import type { NextFunction, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import {
  addTicketAttachmentMetadata,
  addTicketComment,
  assignTicket,
  createTicket,
  deleteTicket,
  getTicketById,
  getTicketMetaOptions,
  listTickets,
  updateTicket,
} from '../services/ticketService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';

const ticketStatusEnum = z.enum([
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'PENDING',
  'WAITING',
  'RESOLVED',
  'CLOSED',
]);

const ticketPriorityEnum = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

export const ticketListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: ticketStatusEnum.optional(),
  priority: ticketPriorityEnum.optional(),
  category: z.string().trim().max(80).optional(),
  assigneeId: z.string().trim().max(64).optional(),
  requesterId: z.string().uuid().optional(),
  sortBy: z.enum(['createdAt', 'updatedAt', 'priority', 'dueAt']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createTicketSchema = z.object({
  subject: z.string().trim().min(5).max(160),
  description: z.string().trim().min(15).max(4000),
  category: z.string().trim().min(2).max(80),
  priority: ticketPriorityEnum.default('MEDIUM'),
  requesterEmail: z.string().trim().email().max(160).optional(),
  assetId: z.string().uuid().nullable().optional(),
  assetTag: z.string().trim().max(32).nullable().optional(),
  assigneeId: z.string().uuid().nullable().optional(),
});

export const updateTicketSchema = z.object({
  subject: z.string().trim().min(5).max(160).optional(),
  description: z.string().trim().min(15).max(4000).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  priority: ticketPriorityEnum.optional(),
  status: ticketStatusEnum.optional(),
  assetId: z.string().uuid().nullable().optional(),
  resolutionSummary: z.string().trim().max(2000).nullable().optional(),
  note: z.string().trim().max(500).optional(),
});

export const assignTicketSchema = z.object({
  assigneeId: z.string().uuid().nullable(),
  note: z.string().trim().max(300).optional(),
});

export const createCommentSchema = z.object({
  body: z.string().trim().min(1).max(3000),
  isInternal: z.boolean().default(false),
});

export const createAttachmentMetadataSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  mimeType: z.string().trim().min(3).max(120),
  sizeBytes: z.coerce.number().int().min(1).max(25 * 1024 * 1024),
});

type QueryReq<T> = AuthenticatedRequest & { validatedQuery?: T };

function actorFromReq(req: AuthenticatedRequest) {
  return {
    id: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    roleCode: req.authUser!.roleCode,
  };
}

export async function listTicketsController(
  req: QueryReq<z.infer<typeof ticketListQuerySchema>>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await listTickets(actorFromReq(req), req.validatedQuery ?? {});
    sendSuccess(res, result.items, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getTicketMetaOptionsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getTicketMetaOptions(actorFromReq(req));
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function getTicketController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getTicketById(actorFromReq(req), req.params.id);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function createTicketController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await createTicket(actorFromReq(req), req.body, req.ip);
    sendSuccess(res, data, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateTicketController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await updateTicket(actorFromReq(req), req.params.id, req.body, req.ip);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function assignTicketController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await assignTicket(
      actorFromReq(req),
      req.params.id,
      req.body.assigneeId,
      req.body.note,
      req.ip
    );
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function addTicketCommentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await addTicketComment(actorFromReq(req), req.params.id, req.body, req.ip);
    sendSuccess(res, data, 201);
  } catch (error) {
    next(error);
  }
}

export async function addTicketAttachmentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await addTicketAttachmentMetadata(
      actorFromReq(req),
      req.params.id,
      req.body,
      req.ip
    );
    sendSuccess(res, data, 201);
  } catch (error) {
    next(error);
  }
}

export async function deleteTicketController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await deleteTicket(actorFromReq(req), req.params.id, req.ip);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}
