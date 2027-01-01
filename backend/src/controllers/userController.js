import { User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess, toSafeUser } from '../utils/response.js';

/**
 * GET /api/users — Admin only
 */
export async function listUsers(_req, res) {
  const users = await User.find({})
    .select('name email role isActive createdAt updatedAt')
    .sort({ createdAt: -1 });

  return sendSuccess(res, 200, {
    users: users.map(toSafeUser),
    total: users.length,
  });
}

/**
 * GET /api/users/:userId — Resource owner or Admin
 */
export async function getUserById(req, res) {
  const user = await User.findById(req.params.userId).select(
    'name email role isActive createdAt updatedAt'
  );

  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  return sendSuccess(res, 200, {
    user: toSafeUser(user),
  });
}
