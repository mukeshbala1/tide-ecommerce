/**
 * Consistent JSON response helpers for the TIDE REST API.
 */
export function sendSuccess(res, statusCode, data, message = undefined) {
  const payload = {
    success: true,
    ...(message ? { message } : {}),
    data,
  };
  return res.status(statusCode).json(payload);
}

/**
 * Formats integer paise to INR rupee string (e.g. 129900 -> "1299.00").
 * All DB storage and server-side arithmetic stay strictly in integer paise.
 */
export function paiseToRupees(paise) {
  if (!Number.isInteger(paise) || paise < 0) {
    throw new Error('Monetary value must be a non-negative integer in paise');
  }
  return (paise / 100).toFixed(2);
}

/**
 * Safely maps a User document to a public/client profile without passwordHash.
 */
export function toSafeUser(userDoc) {
  return {
    id: userDoc._id.toString(),
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    isActive: userDoc.isActive,
    createdAt: userDoc.createdAt,
    updatedAt: userDoc.updatedAt,
  };
}
