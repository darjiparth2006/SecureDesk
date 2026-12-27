import { PrismaClient } from '@prisma/client';
import { env } from './env.ts';

let prismaInstance: PrismaClient | null = null;

export function isDatabaseConfigured(): boolean {
  return env.hasDatabaseUrl && env.databaseUrl !== null;
}

export function getPrismaClient(): PrismaClient | null {
  if (!isDatabaseConfigured()) {
    return null;
  }

  if (!prismaInstance) {
    prismaInstance = new PrismaClient({
      log: env.isProduction ? ['error'] : ['warn', 'error'],
    });
  }

  return prismaInstance;
}

export async function disconnectPrisma(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }
}
