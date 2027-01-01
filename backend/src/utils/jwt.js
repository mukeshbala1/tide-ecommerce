import jwt from 'jsonwebtoken';

/**
 * Signs a short/configured JWT containing only non-sensitive subject metadata.
 * Authorization ALWAYS re-reads role & active status from MongoDB.
 */
export function signAccessToken(user, config) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    config.jwtSecret,
    {
      expiresIn: config.jwtExpiresIn,
      issuer: 'tide-ecommerce-api',
      audience: 'tide-ecommerce-client',
    }
  );
}

/**
 * Verifies JWT signature, expiry, issuer, and audience.
 */
export function verifyAccessToken(token, config) {
  return jwt.verify(token, config.jwtSecret, {
    issuer: 'tide-ecommerce-api',
    audience: 'tide-ecommerce-client',
  });
}
