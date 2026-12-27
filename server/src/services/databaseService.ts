import type { PrismaClient } from '@prisma/client';
import { env } from '../config/env.ts';
import { getPrismaClient, isDatabaseConfigured } from '../config/prisma.ts';
import { AppError } from '../utils/apiResponse.ts';

export interface DatabaseHealthStatus {
  configured: boolean;
  connected: boolean;
  status: 'connected' | 'not_configured' | 'connection_error';
  provider: 'postgresql';
  orm: 'prisma';
  message: string;
  latencyMs?: number;
}

export function requireDatabase(): PrismaClient {
  const prisma = getPrismaClient();
  if (!prisma) {
    throw new AppError(
      503,
      'DATABASE_NOT_CONFIGURED',
      env.hasMalformedDatabaseUrl
        ? 'DATABASE_URL is present but does not use a valid postgresql:// or postgres:// scheme.'
        : 'PostgreSQL database is not configured. Set DATABASE_URL in server environment variables to query live records.'
    );
  }
  return prisma;
}

export async function checkDatabaseHealth(): Promise<DatabaseHealthStatus> {
  if (!isDatabaseConfigured()) {
    return {
      configured: false,
      connected: false,
      status: 'not_configured',
      provider: 'postgresql',
      orm: 'prisma',
      message: env.hasMalformedDatabaseUrl
        ? 'DATABASE_URL must begin with postgresql:// or postgres://.'
        : 'DATABASE_URL is not configured. Running in Phase 1 Demo Preview mode.',
    };
  }

  const prisma = getPrismaClient();
  if (!prisma) {
    return {
      configured: false,
      connected: false,
      status: 'not_configured',
      provider: 'postgresql',
      orm: 'prisma',
      message: 'Prisma client could not be initialized because DATABASE_URL is missing.',
    };
  }

  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      configured: true,
      connected: true,
      status: 'connected',
      provider: 'postgresql',
      orm: 'prisma',
      message: 'PostgreSQL connection verified via Prisma ORM.',
      latencyMs: Date.now() - start,
    };
  } catch {
    return {
      configured: true,
      connected: false,
      status: 'connection_error',
      provider: 'postgresql',
      orm: 'prisma',
      message: 'DATABASE_URL is set, but the PostgreSQL server could not be reached.',
      latencyMs: Date.now() - start,
    };
  }
}
