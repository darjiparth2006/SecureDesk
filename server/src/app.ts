import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.ts';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.ts';
import { apiRateLimiter } from './middleware/rateLimiter.ts';
import { requestLogger } from './middleware/requestLogger.ts';
import apiRouter from './routes/index.ts';
import { AppError } from './utils/apiResponse.ts';

export function createApiApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, '');
        if (env.corsOrigins.includes(normalized)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'CORS_ORIGIN_DENIED', 'Origin not allowed by CORS policy.'));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
      credentials: false,
    })
  );

  app.use(requestLogger);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  app.use('/api', apiRateLimiter, apiRouter);
  app.use('/api/*', notFoundHandler);
  app.use('/api', errorHandler);

  return app;
}
