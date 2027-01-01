import mongoose from 'mongoose';
import { User, Product } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * Extracts Bearer token from Authorization header.
 */
function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') {
    return null;
  }
  const [scheme, token] = authHeader.trim().split(/\s+/);
  if (scheme !== 'Bearer' || !token) {
    return null;
  }
  return token;
}

/**
 * Builds authentication middleware bound to validated runtime config.
 * ALWAYS re-reads the user's current role & isActive status from MongoDB so
 * outdated JWT claims cannot retain revoked privileges.
 */
export function createAuthenticate(config) {
  return async function authenticate(req, _res, next) {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        return next(
          new ApiError(401, 'Authentication token is required', 'AUTH_TOKEN_MISSING')
        );
      }

      let payload;
      try {
        payload = verifyAccessToken(token, config);
      } catch (err) {
        const isExpired = err?.name === 'TokenExpiredError';
        return next(
          new ApiError(
            401,
            isExpired
              ? 'Authentication token has expired'
              : 'Invalid authentication token',
            isExpired ? 'AUTH_TOKEN_EXPIRED' : 'AUTH_TOKEN_INVALID'
          )
        );
      }

      if (!payload?.sub || !mongoose.isValidObjectId(payload.sub)) {
        return next(
          new ApiError(401, 'Invalid authentication token subject', 'AUTH_TOKEN_INVALID')
        );
      }

      const user = await User.findById(payload.sub).select('name email role isActive createdAt updatedAt');
      if (!user) {
        return next(
          new ApiError(401, 'Account associated with this token no longer exists', 'AUTH_USER_NOT_FOUND')
        );
      }

      if (!user.isActive) {
        return next(
          new ApiError(403, 'Account is inactive. Please contact support.', 'ACCOUNT_INACTIVE')
        );
      }

      req.user = user;
      req.authTokenPayload = payload;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * Ensures the authenticated user's account is active.
 */
export function requireActiveAccount(req, _res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required', 'AUTH_REQUIRED'));
  }
  if (!req.user.isActive) {
    return next(
      new ApiError(403, 'Account is inactive. Please contact support.', 'ACCOUNT_INACTIVE')
    );
  }
  return next();
}

/**
 * Restricts route access to users whose LIVE database role is in allowedRoles.
 */
export function authorizeRoles(...allowedRoles) {
  return function roleGuard(req, _res, next) {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required', 'AUTH_REQUIRED'));
    }
    if (!req.user.isActive) {
      return next(new ApiError(403, 'Account is inactive', 'ACCOUNT_INACTIVE'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          'You do not have permission to perform this action',
          'FORBIDDEN_ROLE'
        )
      );
    }
    return next();
  };
}

/**
 * Enforces product ownership:
 * - Admin can access any product
 * - Sales Person can access only products where product.owner matches req.user._id
 * - User is denied with 403
 */
export function requireProductOwnership(paramName = 'id', ProductModel = Product) {
  return async function productOwnershipGuard(req, _res, next) {
    try {
      if (!req.user) {
        return next(new ApiError(401, 'Authentication required', 'AUTH_REQUIRED'));
      }
      if (!req.user.isActive) {
        return next(new ApiError(403, 'Account is inactive', 'ACCOUNT_INACTIVE'));
      }

      const productId = req.params?.[paramName];
      if (!productId || !mongoose.isValidObjectId(productId)) {
        return next(
          new ApiError(400, `Invalid identifier for "${paramName}"`, 'INVALID_OBJECT_ID')
        );
      }

      if (req.user.role === 'user') {
        return next(
          new ApiError(403, 'Users cannot manage products', 'FORBIDDEN_ROLE')
        );
      }

      const product = await ProductModel.findById(productId);
      if (!product) {
        return next(new ApiError(404, 'Product not found', 'PRODUCT_NOT_FOUND'));
      }

      if (req.user.role === 'admin') {
        req.targetProduct = product;
        return next();
      }

      if (
        req.user.role === 'sales' &&
        product.owner?.toString() === req.user._id.toString()
      ) {
        req.targetProduct = product;
        return next();
      }

      return next(
        new ApiError(
          403,
          'You can only access or modify products that you own',
          'FORBIDDEN_PRODUCT_OWNERSHIP'
        )
      );
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * Enforces user-scoped resource ownership:
 * - Admin can access any user's resource
 * - Non-admin users can access only resources matching their own req.user._id
 */
export function requireUserOwnership(paramName = 'userId') {
  return function userOwnershipGuard(req, _res, next) {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required', 'AUTH_REQUIRED'));
    }
    if (!req.user.isActive) {
      return next(new ApiError(403, 'Account is inactive', 'ACCOUNT_INACTIVE'));
    }

    const targetUserId = req.params?.[paramName];
    if (!targetUserId || !mongoose.isValidObjectId(targetUserId)) {
      return next(
        new ApiError(400, `Invalid identifier for "${paramName}"`, 'INVALID_OBJECT_ID')
      );
    }

    if (
      req.user.role === 'admin' ||
      targetUserId === req.user._id.toString()
    ) {
      return next();
    }

    return next(
      new ApiError(
        403,
        'You can only access your own account resources',
        'FORBIDDEN_RESOURCE_OWNERSHIP'
      )
    );
  };
}
