import mongoose from 'mongoose';
import { SystemGuard, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess, toSafeUser } from '../utils/response.js';
import { escapeRegex } from '../utils/slug.js';

const ADMIN_ROLE_LOCK_ID = 'admin_role_lock';

/**
 * Ensures the shared serialization guard document exists before entering a transaction
 * so MongoDB never attempts implicit collection creation inside a multi-doc transaction.
 */
async function ensureAdminRoleLockExists() {
  try {
    await SystemGuard.updateOne(
      { _id: ADMIN_ROLE_LOCK_ID },
      { $setOnInsert: { version: 0 } },
      { upsert: true }
    );
  } catch (err) {
    // Concurrent upsert on the same _id is harmless
    if (err?.code !== 11000) throw err;
  }
}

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
 * Serializes ALL role mutations inside a MongoDB replica-set transaction using a shared
 * `SystemGuard` write-lock document so concurrent demotions of DIFFERENT administrators
 * cannot bypass last-admin protection via snapshot write skew.
 * Also revalidates the acting administrator's live role and active status inside the
 * transaction before committing any mutation.
 */
export async function updateUserRole(req, res) {
  const targetId = req.params.id;
  const actorId = req.user._id;
  const { role: nextRole } = req.body;

  await ensureAdminRoleLockExists();

  const session = await mongoose.startSession();
  let updatedUser = null;
  let unchanged = false;

  try {
    await session.withTransaction(async () => {
      updatedUser = null;
      unchanged = false;

      // 1. Serialize concurrent role changes across all documents via shared guard write
      await SystemGuard.findOneAndUpdate(
        { _id: ADMIN_ROLE_LOCK_ID },
        { $inc: { version: 1 } },
        { session, returnDocument: 'after' }
      );

      // 2. Revalidate acting administrator inside the serialized transaction
      const actor = await User.findById(actorId)
        .select('role isActive')
        .session(session);
      if (!actor || !actor.isActive || actor.role !== 'admin') {
        throw new ApiError(
          403,
          'Your administrator privileges are no longer active',
          'FORBIDDEN_ROLE'
        );
      }

      // 3. Re-read target user inside the serialized transaction
      const target = await User.findById(targetId)
        .select('name email role isActive createdAt updatedAt')
        .session(session);
      if (!target) {
        throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
      }

      if (target.role === nextRole) {
        updatedUser = target;
        unchanged = true;
        return;
      }

      // 4. Guarantee at least one active administrator always remains
      if (target.role === 'admin' && target.isActive && nextRole !== 'admin') {
        const otherActiveAdmins = await User.countDocuments({
          role: 'admin',
          isActive: true,
          _id: { $ne: target._id },
        }).session(session);

        if (otherActiveAdmins === 0) {
          throw new ApiError(
            409,
            'Cannot demote the last active administrator account',
            'LAST_ADMIN_PROTECTED'
          );
        }
      }

      target.role = nextRole;
      await target.save({ session });
      updatedUser = target;
    });
  } finally {
    await session.endSession();
  }

  return sendSuccess(
    res,
    200,
    { user: toSafeUser(updatedUser), unchanged },
    unchanged ? 'User already has this role' : `User role updated to ${nextRole}`
  );
}
