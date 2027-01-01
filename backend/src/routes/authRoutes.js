import { Router } from 'express';
import { createAuthController } from '../controllers/authController.js';
import { createAuthenticate } from '../middleware/auth.js';
import { createAuthRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { loginSchema, registerSchema } from '../validators/authValidators.js';

export function createAuthRouter(config) {
  const router = Router();
  const controller = createAuthController(config);
  const authenticate = createAuthenticate(config);
  const authLimiter = createAuthRateLimiter(config);

  router.post(
    '/register',
    authLimiter,
    validateRequest(registerSchema),
    asyncHandler(controller.register)
  );

  router.post(
    '/login',
    authLimiter,
    validateRequest(loginSchema),
    asyncHandler(controller.login)
  );

  router.get('/me', authenticate, asyncHandler(controller.getMe));

  return router;
}
