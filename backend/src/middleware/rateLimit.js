import rateLimit from 'express-rate-limit';

/**
 * Protects authentication endpoints from brute-force and credential stuffing attacks.
 */
export function createAuthRateLimiter(config) {
  return rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: config.isTest ? 500 : 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication attempts. Please try again later.',
      },
    },
  });
}
