import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { ApiError } from '../utils/ApiError.js';

/**
 * Checks whether Razorpay credentials are configured.
 */
export function isRazorpayConfigured(config) {
  const r = config?.razorpay;
  return Boolean(r?.keyId && r?.keySecret);
}

/**
 * Enforces Test Mode credentials exclusively so no live payments can accidentally occur.
 */
export function assertRazorpayTestModeConfig(config) {
  if (!isRazorpayConfigured(config)) {
    throw new ApiError(
      503,
      'Razorpay payment service is not configured on the server',
      'RAZORPAY_NOT_CONFIGURED'
    );
  }
  if (!config.razorpay.keyId.startsWith('rzp_test_')) {
    throw new ApiError(
      503,
      'Only Razorpay Test Mode credentials (rzp_test_*) are permitted in this environment',
      'RAZORPAY_TEST_MODE_REQUIRED'
    );
  }
}

/**
 * Creates a real official Razorpay SDK client (or returns injected mock client in tests).
 */
export function getRazorpayClient(config, overrideClient = null) {
  if (overrideClient) return overrideClient;
  assertRazorpayTestModeConfig(config);
  return new Razorpay({
    key_id: config.razorpay.keyId,
    key_secret: config.razorpay.keySecret,
  });
}

/**
 * Generates expected HMAC SHA-256 hex signature for `${orderId}|${paymentId}`.
 */
export function computeRazorpaySignature(orderId, paymentId, keySecret) {
  return crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

/**
 * Constant-time HMAC SHA-256 signature verification preventing timing side-channels.
 */
export function verifyRazorpaySignature({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  keySecret,
}) {
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !keySecret) {
    return false;
  }

  const expectedHex = computeRazorpaySignature(
    razorpayOrderId,
    razorpayPaymentId,
    keySecret
  );
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const receivedBuf = Buffer.from(String(razorpaySignature), 'utf8');

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
