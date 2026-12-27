import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.ts';
import { checkDatabaseHealth } from '../services/databaseService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';

export async function getHealth(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendSuccess(res, {
      status: 'ok',
      service: 'SecureDesk API',
      environment: env.nodeEnv,
      databaseConfigured: env.hasDatabaseUrl,
      aiConfigured: env.hasGeminiApiKey,
      jwtSecretConfigured: env.hasJwtSecret,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

export async function getDbHealth(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const dbStatus = await checkDatabaseHealth();
    const statusCode = dbStatus.connected ? 200 : 503;

    res.status(statusCode).json({
      success: dbStatus.connected,
      data: dbStatus,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}
