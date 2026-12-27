import type { NextFunction, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import {
  createDepartment,
  createEmployee,
  deactivateEmployee,
  deleteDepartment,
  getEmployeeProfile,
  listDepartments,
  listOrganizationEmployees,
  updateDepartment,
  updateEmployee,
} from '../services/employeeService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';

export const employeeListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  department: z.string().trim().max(80).optional(),
  accountStatus: z.enum(['ACTIVE', 'INVITED', 'SUSPENDED', 'DEACTIVATED']).optional(),
  includeInactive: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createEmployeeSchema = z.object({
  employeeCode: z.string().trim().min(2).max(24),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  departmentId: z.string().uuid().nullable().optional(),
  roleCode: z.enum(['EMPLOYEE', 'TECHNICIAN', 'ADMIN']).default('EMPLOYEE'),
  jobTitle: z.string().trim().max(100).nullable().optional(),
  location: z.string().trim().max(120).nullable().optional(),
});

export const updateEmployeeSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  departmentId: z.string().uuid().nullable().optional(),
  roleCode: z.enum(['EMPLOYEE', 'TECHNICIAN', 'ADMIN']).optional(),
  jobTitle: z.string().trim().max(100).nullable().optional(),
  location: z.string().trim().max(120).nullable().optional(),
  accountStatus: z.enum(['ACTIVE', 'INVITED', 'SUSPENDED', 'DEACTIVATED']).optional(),
});

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(16),
  costCenter: z.string().trim().max(32).nullable().optional(),
});

export const updateDepartmentSchema = createDepartmentSchema.partial();

type QueryReq<T> = AuthenticatedRequest & { validatedQuery?: T };

export async function listEmployeesController(
  req: QueryReq<z.infer<typeof employeeListQuerySchema>>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await listOrganizationEmployees(
      req.authUser!.organizationId,
      req.validatedQuery ?? {}
    );
    sendSuccess(res, result.items, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getEmployeeController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getEmployeeProfile(req.authUser!.organizationId, req.params.id);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function createEmployeeController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await createEmployee(
      req.authUser!.organizationId,
      req.authUser!.id,
      req.body,
      req.ip
    );
    sendSuccess(res, data, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateEmployeeController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await updateEmployee(
      req.authUser!.organizationId,
      req.authUser!.id,
      req.params.id,
      req.body,
      req.ip
    );
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function deactivateEmployeeController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await deactivateEmployee(
      req.authUser!.organizationId,
      req.authUser!.id,
      req.params.id,
      req.ip
    );
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function listDepartmentsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await listDepartments(req.authUser!.organizationId);
    sendSuccess(res, data, 200, { count: data.length });
  } catch (error) {
    next(error);
  }
}

export async function createDepartmentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await createDepartment(
      req.authUser!.organizationId,
      req.authUser!.id,
      req.body,
      req.ip
    );
    sendSuccess(res, data, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateDepartmentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await updateDepartment(
      req.authUser!.organizationId,
      req.authUser!.id,
      req.params.id,
      req.body,
      req.ip
    );
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function deleteDepartmentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await deleteDepartment(
      req.authUser!.organizationId,
      req.authUser!.id,
      req.params.id,
      req.ip
    );
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}
