import { Router } from 'express';
import {
  getUserById,
  listUsers,
  updateUserRole,
} from '../controllers/userController.js';
import {
  authorizeRoles,
  createAuthenticate,
  requireUserOwnership,
} from '../middleware/auth.js';
import { validateObjectId, validateRequest } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  listUsersQuerySchema,
  updateUserRoleSchema,
} from '../validators/dashboardValidators.js';

export function createUserRouter(config) {
  const router = Router();
  const authenticate = createAuthenticate(config);

  // Admin-only listing of safe user profiles with search, filter, and pagination
  router.get(
    '/',
    authenticate,
    authorizeRoles('admin'),
    validateRequest(listUsersQuerySchema, 'query'),
    asyncHandler(listUsers)
  );

  // Admin-only role management with last-admin protection
  router.patch(
    '/:id/role',
    authenticate,
    authorizeRoles('admin'),
    validateObjectId('id'),
    validateRequest(updateUserRoleSchema),
    asyncHandler(updateUserRole)
  );

  // Resource owner or Admin can read a user profile
  router.get(
    '/:userId',
    authenticate,
    validateObjectId('userId'),
    requireUserOwnership('userId'),
    asyncHandler(getUserById)
  );

  return router;
}
