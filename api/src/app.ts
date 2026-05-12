import express, { type Application, type Request, type Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import { rateLimit } from 'express-rate-limit';
 
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import { logger } from './shared/utils/logger.js';
import {
  requestId,
  httpLogger,
  notFoundHandler,
  errorHandler,
} from './shared/middleware/index.js';
import { authRouter } from './modules/auth/routes.js';
import { usersRouter } from './modules/users/routes.js';
 
export const createApp = (): Application => {
  const app = express();
 
  app.disable('x-powered-by');
  // Trust the first proxy hop (e.g., nginx, cloudflare). Tune per deployment.
  app.set('trust proxy', 1);
 
  // Security headers
  app.use(helmet());
 
  // CORS (allowlist from env; never `*` with credentials)
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      credentials: true,
    }),
  );
 
  // Body parsers (size-capped per env)
  app.use(express.json({ limit: env.JSON_BODY_LIMIT }));
  app.use(express.urlencoded({ extended: false, limit: env.JSON_BODY_LIMIT }));
 
  // gzip
  app.use(compression());
 
  // Tracing / logging — requestId BEFORE httpLogger so the logger picks it up
  app.use(requestId);
  app.use(httpLogger);
 
  // Global rate limit. Auth-specific stricter limits live inside authRouter.
  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      limit: env.RATE_LIMIT_MAX,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
    }),
  );
 
  // Liveness — process is up
  app.get('/health', (_req: Request, res: Response): void => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      env: env.NODE_ENV,
    });
  });
 
  // Readiness — process can serve traffic (DB reachable)
  app.get('/health/ready', async (_req: Request, res: Response): Promise<void> => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ready', db: 'ok' });
    } catch (err) {
      logger.warn({ err }, 'readiness check failed');
      res.status(503).json({ status: 'not_ready', db: 'failed' });
    }
  });
 
  // Module routers
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
 
  // 404 + global error handler (must be last)
  app.use(notFoundHandler);
  app.use(errorHandler);
 
  return app;
};