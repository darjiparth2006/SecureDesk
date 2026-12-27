import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createApiApp } from './server/src/app.ts';
import { env } from './server/src/config/env.ts';
import { disconnectPrisma } from './server/src/config/prisma.ts';
import { logger } from './server/src/utils/logger.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer(): Promise<void> {
  const app = createApiApp();
  const distDir = path.resolve(__dirname, 'dist');

  if (!env.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    logger.warn('Production build directory dist/ not found; serving API routes only.');
  }

  const server = app.listen(env.port, '0.0.0.0', () => {
    logger.info(`SecureDesk server running on http://0.0.0.0:${env.port}`, {
      environment: env.nodeEnv,
      databaseConfigured: env.hasDatabaseUrl,
    });
  });

  const gracefulShutdown = async (signal: string) => {
    logger.info(`Shutting down SecureDesk (${signal})`);
    server.close(async () => {
      await disconnectPrisma();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => {
    void gracefulShutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void gracefulShutdown('SIGTERM');
  });
}

void startServer();
