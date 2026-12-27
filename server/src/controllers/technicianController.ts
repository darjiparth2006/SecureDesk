import type { NextFunction, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import {
  addTechnicianSkill,
  getTechnicianById,
  listTechnicians,
  reassignTechnicianTickets,
  removeTechnicianSkill,
  updateTechnicianProfile,
} from '../services/technicianService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';

export const technicianListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  availability: z.enum(['AVAILABLE', 'UNAVAILABLE']).optional(),
  workloadStatus: z.enum(['AVAILABLE', 'BUSY', 'OVERLOADED', 'UNAVAILABLE']).optional(),
});

export const updateTechnicianSchema = z.object({
  isAvailable: z.boolean().optional(),
  maxActiveTickets: z.coerce.number().int().min(1).max(50).optional(),
});

export const upsertSkillSchema = z.object({
  skillName: z.string().trim().min(2).max(60),
  proficiency: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT']).default('INTERMEDIATE'),
  yearsOfExp: z.coerce.number().int().min(0).max(40).default(1),
});

export const reassignQueueSchema = z.object({
  targetTechnicianId: z.string().uuid(),
  ticketIds: z.array(z.string().uuid()).max(100).optional(),
  note: z.string().trim().max(300).optional(),
});

type QueryReq<T> = AuthenticatedRequest & { validatedQuery?: T };

function actorFromReq(req: AuthenticatedRequest) {
  return {
    id: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    roleCode: req.authUser!.roleCode,
  };
}

export async function listTechniciansController(
  req: QueryReq<z.infer<typeof technicianListQuerySchema>>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await listTechnicians(actorFromReq(req), req.validatedQuery ?? {});
    sendSuccess(res, data, 200, { count: data.length });
  } catch (error) {
    next(error);
  }
}

export async function getTechnicianController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getTechnicianById(actorFromReq(req), req.params.id);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function updateTechnicianController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await updateTechnicianProfile(
      actorFromReq(req),
      req.params.id,
      req.body,
      req.ip
    );
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function addTechnicianSkillController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await addTechnicianSkill(actorFromReq(req), req.params.id, req.body, req.ip);
    sendSuccess(res, data, 201);
  } catch (error) {
    next(error);
  }
}

export async function removeTechnicianSkillController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await removeTechnicianSkill(
      actorFromReq(req),
      req.params.id,
      req.params.skillId
    );
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function reassignQueueController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await reassignTechnicianTickets(
      actorFromReq(req),
      req.params.id,
      req.body,
      req.ip
    );
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}
