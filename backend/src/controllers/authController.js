import bcrypt from 'bcrypt';
import { User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { signAccessToken } from '../utils/jwt.js';
import { sendSuccess, toSafeUser } from '../utils/response.js';

export function createAuthController(config) {
  /**
   * POST /api/auth/register
   * Public registration ALWAYS creates a standard 'user' account.
   * Any attempt to supply 'admin', 'sales', or an invalid role is rejected explicitly.
   */
  async function register(req, res) {
    const { name, email, password, role } = req.body;

    if (role !== undefined && role !== 'user') {
      if (role === 'admin' || role === 'sales') {
        throw new ApiError(
          403,
          'Public registration cannot assign privileged roles',
          'ROLE_ESCALATION_FORBIDDEN'
        );
      }
      throw new ApiError(
        400,
        'Invalid role specified for registration',
        'INVALID_ROLE'
      );
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail }).lean();
    if (existing) {
      throw new ApiError(
        409,
        'An account with this email already exists',
        'EMAIL_ALREADY_EXISTS'
      );
    }

    const passwordHash = await bcrypt.hash(password, config.bcryptSaltRounds);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'user',
      isActive: true,
    });

    const token = signAccessToken(user, config);

    return sendSuccess(
      res,
      201,
      {
        token,
        user: toSafeUser(user),
      },
      'Account registered successfully'
    );
  }

  /**
   * POST /api/auth/login
   */
  async function login(req, res) {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
    if (!user) {
      throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new ApiError(
        403,
        'Account is inactive. Please contact support.',
        'ACCOUNT_INACTIVE'
      );
    }

    const token = signAccessToken(user, config);

    return sendSuccess(
      res,
      200,
      {
        token,
        user: toSafeUser(user),
      },
      'Signed in successfully'
    );
  }

  /**
   * GET /api/auth/me
   */
  async function getMe(req, res) {
    return sendSuccess(res, 200, {
      user: toSafeUser(req.user),
    });
  }

  return { register, login, getMe };
}
