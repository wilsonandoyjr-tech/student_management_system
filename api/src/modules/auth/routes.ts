import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../../config/env.js';
import { TooManyRequestsError } from '../../shared/errors/app-error.js';
import { asyncHandler } from '../../shared/middleware/async-handler.js';
import { validate } from '../../shared/middleware/validate.js';
import {
  loginBodySchema,
  logoutBodySchema,
  refreshBodySchema,
  registerBodySchema,
} from './dtos/auth.dto.js';
import * as controller from './controller.js';
import { requireAuth } from './middleware.js';
 
// Stricter limits than the global 100/min — auth endpoints attract brute-force.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new TooManyRequestsError('Too many login attempts'));
  },
});
 
const registerLimiter = rateLimit({
  windowMs: env.NODE_ENV === 'production' ? 60 * 60 * 1000 : 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 3 : 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new TooManyRequestsError('Too many registration attempts'));
  },
});
 
const refreshLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new TooManyRequestsError('Too many refresh attempts'));
  },
});
 
export const authRouter = Router();
 
authRouter.post(
  '/register',
  registerLimiter,
  validate({ body: registerBodySchema }),
  asyncHandler(controller.register),
);
 
authRouter.post(
  '/login',
  loginLimiter,
  validate({ body: loginBodySchema }),
  asyncHandler(controller.login),
);
 
authRouter.post(
  '/refresh',
  refreshLimiter,
  validate({ body: refreshBodySchema }),
  asyncHandler(controller.refresh),
);
 
authRouter.post(
  '/logout',
  validate({ body: logoutBodySchema }),
  asyncHandler(controller.logout),
);
 
authRouter.get('/me', requireAuth, asyncHandler(controller.me));
