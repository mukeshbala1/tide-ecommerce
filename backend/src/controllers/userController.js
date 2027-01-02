import { User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess, toSafeUser } from '../utils/response.js';
import { escapeRegex } from '../utils/slug.js';

/**
 * GET /api/users — Admin only (search, role filter, active filter, pagination).
 * Never returns passwordHash or sensitive tokens.
 */
export async function listUsers(req, res) {
  const {
    q,
    role,
    isActive,
    page = 1,
    limit = 10,
  } = req.query;

  const filter = {};
  if (role) filter.role = role;
  if (isActive === 'true') filter.isActive = true;
  if (isActive === 'false') filter.isActive = false;

  if (q) {
    const safePattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: safePattern }, { email: safePattern }];
  }

  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    User.find(filter)
      .select('name email role isActive createdAt updatedAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, {
    users: users.map(toSafeUser),
    total,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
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

/**
 * PATCH /api/users/:id/role — Admin only.
 * Enforces last-administrator protection so the platform can never lock itself out.
 * Role changes take effect immediately because `authenticate` re-reads live DB roles.
 */
export async function updateUserRole(req, res) {
  const targetId = req.params.id;
  const { role: nextRole } = req.body;

  const target = await User.findById(targetId).select(
    'name email role isActive createdAt updatedAt'
  );
  if (!target) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  if (target.role === nextRole) {
    return sendSuccess(
      res,
      200,
      { user: toSafeUser(target), unchanged: true },
      'User already has this role'
    );
  }

  // Prevent accidental removal or demotion of the last active administrator
  if (target.role === 'admin' && nextRole !== 'admin') {
    const otherActiveAdmins = await User.countDocuments({
      role: 'admin',
      isActive: true,
      _id: { $ne: target._id },
    });

    if (otherActiveAdmins === 0) {
      throw new ApiError(
        409,
        'Cannot demote the last active administrator account',
        'LAST_ADMIN_PROTECTED'
      );
    }
  }

  const updated = await User.findOneAndUpdate(
    { _id: target._id, role: target.role },
    { $set: { role: nextRole } },
    {
      returnDocument: 'after',
      runValidators: true,
      projection: 'name email role isActive createdAt updatedAt',
    }
  );

  if (!updated) {
    throw new ApiError(
      409,
      'User role was modified concurrently. Please refresh and try again.',
      'USER_ROLE_CONFLICT'
    );
  }

  return sendSuccess(
    res,
    200,
    { user: toSafeUser(updated), unchanged: false },
    `User role updated to ${nextRole}`
  );
}
