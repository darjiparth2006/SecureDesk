import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { env } from '../config/env.ts';
import { AppError, sendError } from '../utils/apiResponse.ts';
import { logger } from '../utils/logger.ts';

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, 404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} was not found.`);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details, {
      databaseConfigured: env.hasDatabaseUrl,
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    logger.warn('Prisma known request error', { code: err.code });
    sendError(
      res,
      400,
      'DATABASE_QUERY_ERROR',
      'The requested database operation could not be completed.',
      env.isProduction ? undefined : { prismaCode: err.code }
    );
    return;
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    logger.error('Prisma initialization error');
    sendError(
      res,
      503,
      'DATABASE_CONNECTION_FAILED',
      'Unable to establish a connection to the configured PostgreSQL database.',
      undefined,
      { databaseConfigured: env.hasDatabaseUrl }
    );
    return;
  }

  const message = err instanceof Error ? err.message : 'An unexpected server error occurred.';
  logger.error('Unhandled server error', { error: message });

  sendError(
    res,
    500,
    'INTERNAL_SERVER_ERROR',
    env.isProduction ? 'An unexpected internal error occurred.' : message
  );
}
