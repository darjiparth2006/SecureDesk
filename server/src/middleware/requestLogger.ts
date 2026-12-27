import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '../utils/logger.ts';

export type RequestWithId = Request & { requestId?: string };

export function requestLogger(req: RequestWithId, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-request-id');
  const requestId =
    incomingId && incomingId.length <= 64 ? incomingId : crypto.randomUUID().slice(0, 12);

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const start = Date.now();
  res.on('finish', () => {
    if (!req.originalUrl.startsWith('/api')) return;
    const durationMs = Date.now() - start;
    logger.info(`${req.method} ${req.path} ${res.statusCode}`, {
      requestId,
      statusCode: res.statusCode,
      durationMs,
    });
  });

  next();
}
