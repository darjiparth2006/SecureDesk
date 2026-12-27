import type { NextFunction, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import {
  assignAsset,
  createAsset,
  getAssetById,
  getAssetMetaOptions,
  listAssets,
  retireAsset,
  returnAsset,
  updateAsset,
} from '../services/assetService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';

const assetTypeEnum = z.enum([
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
]);

const assetStatusEnum = z.enum(['AVAILABLE', 'ASSIGNED', 'UNDER_MAINTENANCE', 'RETIRED']);
const warrantyStatusEnum = z.enum(['ACTIVE', 'EXPIRING_SOON', 'EXPIRED']);
const assetConditionEnum = z.enum(['EXCELLENT', 'GOOD', 'FAIR', 'NEEDS_REPAIR', 'RETIRED']);

export const assetListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  deviceType: assetTypeEnum.optional(),
  status: assetStatusEnum.optional(),
  warrantyStatus: warrantyStatusEnum.optional(),
  condition: assetConditionEnum.optional(),
  assignedToId: z.string().trim().max(64).optional(),
  sortBy: z
    .enum(['assetTag', 'deviceName', 'purchaseDate', 'warrantyExpiresAt', 'createdAt'])
    .optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createAssetSchema = z.object({
  assetTag: z.string().trim().min(2).max(32),
  serialNumber: z.string().trim().min(2).max(64),
  deviceName: z.string().trim().min(2).max(120),
  deviceType: assetTypeEnum,
  status: assetStatusEnum.optional(),
  manufacturer: z.string().trim().max(80).nullable().optional(),
  model: z.string().trim().max(80).nullable().optional(),
  purchaseDate: z.string().trim().min(8).max(32),
  warrantyExpiresAt: z.string().trim().max(32).nullable().optional(),
  condition: assetConditionEnum.optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  assignedToId: z.string().uuid().nullable().optional(),
});

export const updateAssetSchema = z.object({
  deviceName: z.string().trim().min(2).max(120).optional(),
  deviceType: assetTypeEnum.optional(),
  status: assetStatusEnum.optional(),
  manufacturer: z.string().trim().max(80).nullable().optional(),
  model: z.string().trim().max(80).nullable().optional(),
  purchaseDate: z.string().trim().min(8).max(32).optional(),
  warrantyExpiresAt: z.string().trim().max(32).nullable().optional(),
  condition: assetConditionEnum.optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const assignAssetSchema = z.object({
  userId: z.string().uuid(),
  notes: z.string().trim().max(500).optional(),
});

export const returnAssetSchema = z.object({
  condition: assetConditionEnum.optional(),
  nextStatus: z.enum(['AVAILABLE', 'UNDER_MAINTENANCE']).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const retireAssetSchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

type QueryReq<T> = AuthenticatedRequest & { validatedQuery?: T };

function actorFromReq(req: AuthenticatedRequest) {
  return {
    id: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    roleCode: req.authUser!.roleCode,
  };
}

export async function listAssetsController(
  req: QueryReq<z.infer<typeof assetListQuerySchema>>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await listAssets(actorFromReq(req), req.validatedQuery ?? {});
    sendSuccess(res, result.items, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getAssetMetaOptionsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getAssetMetaOptions(actorFromReq(req));
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function getAssetController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getAssetById(actorFromReq(req), req.params.id);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function createAssetController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await createAsset(actorFromReq(req), req.body, req.ip);
    sendSuccess(res, data, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateAssetController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await updateAsset(actorFromReq(req), req.params.id, req.body, req.ip);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function assignAssetController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await assignAsset(
      actorFromReq(req),
      req.params.id,
      req.body.userId,
      req.body.notes,
      req.ip
    );
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function returnAssetController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await returnAsset(actorFromReq(req), req.params.id, req.body, req.ip);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function retireAssetController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await retireAsset(actorFromReq(req), req.params.id, req.body?.notes, req.ip);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}
