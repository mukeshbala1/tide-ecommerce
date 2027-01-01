import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';

/**
 * Validates req.body, req.query, or req.params using a Zod schema.
 */
export function validateRequest(schema, target = 'body') {
  return function validateMiddleware(req, _res, next) {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || target,
        message: issue.message,
      }));
      return next(
        new ApiError(400, 'Request validation failed', 'VALIDATION_ERROR', details)
      );
    }
    req[target] = result.data;
    return next();
  };
}

/**
 * Ensures a route parameter is a syntactically valid 24-char MongoDB ObjectId.
 */
export function validateObjectId(paramName = 'id') {
  return function objectIdMiddleware(req, _res, next) {
    const value = req.params?.[paramName];
    if (!value || !mongoose.isValidObjectId(value)) {
      return next(
        new ApiError(400, `Invalid identifier for "${paramName}"`, 'INVALID_OBJECT_ID')
      );
    }
    return next();
  };
}
