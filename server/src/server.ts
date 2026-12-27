import { createApiApp } from './app.ts';
import { env } from './config/env.ts';
import { disconnectPrisma } from './config/prisma.ts';
import { logger } from './utils/logger.ts';

const app = createApiApp();

const server = app.listen(env.port, '0.0.0.0', () => {
  logger.info(`SecureDesk API listening on port ${env.port}`, {
    environment: env.nodeEnv,
    databaseConfigured: env.hasDatabaseUrl,
  });
});

async function shutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}, shutting down gracefully`);
  server.close(async () => {
    await disconnectPrisma();
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
