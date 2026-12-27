import type { NextFunction, Request, Response } from 'express';
import { z, ZodError, type ZodType } from 'zod';
import { AppError } from '../utils/apiResponse.ts';

const uuidParamSchema = z.string().uuid('Parameter must be a valid UUID.');

export function validateUuidParam(paramName = 'id') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = uuidParamSchema.safeParse(req.params[paramName]);
    if (!parsed.success) {
      next(new AppError(400, 'VALIDATION_ERROR', `Invalid "${paramName}" identifier format.`));
      return;
    }
    next();
  };
}

export function validateQuery<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const parsed = schema.parse(req.query);
      (req as Request & { validatedQuery: T }).validatedQuery = parsed;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        next(new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters.', error.flatten().fieldErrors));
        return;
      }
      next(error);
    }
  };
}

export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        next(new AppError(400, 'VALIDATION_ERROR', 'Invalid request payload.', error.flatten().fieldErrors));
        return;
      }
      next(error);
    }
  };
}
