import { ApiError } from '../utils/ApiError.js';

export function notFoundHandler(req, _res, next) {
  next(
    new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND')
  );
}

/**
 * Centralized safe error handler.
 * Never leaks stack traces, DB URIs, credentials, or password hashes in production.
 */
export function createErrorHandler(config) {
  return function errorHandler(err, req, res, _next) {
    let statusCode = err?.statusCode || 500;
    let code = err?.code || 'INTERNAL_SERVER_ERROR';
    let message = err?.isOperational
      ? err.message
      : 'An unexpected server error occurred';
    let details = err?.isOperational ? err.details : undefined;

    // Malformed JSON request body
    if (err?.type === 'entity.parse.failed') {
      statusCode = 400;
      code = 'INVALID_JSON';
      message = 'Request body contains invalid JSON';
    } else if (err?.type === 'entity.too.large') {
      statusCode = 413;
      code = 'PAYLOAD_TOO_LARGE';
      message = 'Request body exceeds the allowed size limit';
    } else if (err?.message === 'CORS_ORIGIN_NOT_ALLOWED') {
      statusCode = 403;
      code = 'CORS_FORBIDDEN';
      message = 'Origin is not permitted by CORS policy';
    } else if (err?.name === 'ValidationError' && err?.errors) {
      statusCode = 400;
      code = 'VALIDATION_ERROR';
      message = 'Database validation failed';
      details = Object.values(err.errors).map((e) => ({
        field: e.path,
        message: e.message,
      }));
    } else if (err?.name === 'CastError') {
      statusCode = 400;
      code = 'INVALID_IDENTIFIER';
      message = `Invalid value provided for field "${err.path}"`;
    } else if (err?.code === 11000) {
      statusCode = 409;
      code = 'DUPLICATE_KEY';
      const field = Object.keys(err.keyPattern || {})[0] || 'field';
      message = `A record with this ${field} already exists`;
    } else if (err?.name === 'JsonWebTokenError') {
      statusCode = 401;
      code = 'AUTH_TOKEN_INVALID';
      message = 'Invalid authentication token';
    } else if (err?.name === 'TokenExpiredError') {
      statusCode = 401;
      code = 'AUTH_TOKEN_EXPIRED';
      message = 'Authentication token has expired';
    }

    if (!config.isTest && (!err?.isOperational || statusCode >= 500)) {
      console.error(
        `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${statusCode} (${code}): ${
          config.isProduction ? 'server error' : err?.message
        }`
      );
    }

    const body = {
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        ...(!config.isProduction && !config.isTest && err?.stack && statusCode >= 500
          ? { stack: err.stack }
          : {}),
      },
    };

    return res.status(statusCode).json(body);
  };
}
