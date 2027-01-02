import { Router } from 'express';
import { getAdminStats, getSalesStats } from '../controllers/statsController.js';
import { authorizeRoles, createAuthenticate } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createStatsRouter(config) {
  const router = Router();
  const authenticate = createAuthenticate(config);

  router.use(authenticate);

  router.get('/admin', authorizeRoles('admin'), asyncHandler(getAdminStats));
  router.get(
    '/sales',
    authorizeRoles('sales', 'admin'),
    asyncHandler(getSalesStats)
  );

  return router;
}
