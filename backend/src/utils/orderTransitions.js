import { ApiError } from './ApiError.js';

export const PAYMENT_TRANSITIONS = Object.freeze({
  pending: Object.freeze(['pending', 'failed', 'paid']),
  failed: Object.freeze(['failed', 'paid']),
  paid: Object.freeze(['paid', 'refunded']),
  refunded: Object.freeze(['refunded']),
});

export const ORDER_TRANSITIONS = Object.freeze({
  pending: Object.freeze(['pending', 'confirmed', 'cancelled']),
  confirmed: Object.freeze(['confirmed', 'processing', 'cancelled']),
  processing: Object.freeze(['processing', 'shipped', 'cancelled']),
  shipped: Object.freeze(['shipped', 'delivered']),
  delivered: Object.freeze(['delivered']),
  cancelled: Object.freeze(['cancelled']),
});

export function canTransitionPayment(from, to) {
  return Boolean(PAYMENT_TRANSITIONS[from]?.includes(to));
}

export function canTransitionOrder(from, to) {
  return Boolean(ORDER_TRANSITIONS[from]?.includes(to));
}

/**
 * Guards payment state transitions.
 * `paid -> refunded` strictly requires `refundVerified: true` from an authoritative source.
 */
export function assertPaymentTransition(from, to, { refundVerified = false } = {}) {
  if (!canTransitionPayment(from, to)) {
    throw new ApiError(
      409,
      `Invalid payment state transition from "${from}" to "${to}"`,
      'INVALID_PAYMENT_TRANSITION'
    );
  }
  if (from === 'paid' && to === 'refunded' && !refundVerified) {
    throw new ApiError(
      403,
      'Verified refund confirmation is required to transition a paid order to refunded',
      'REFUND_VERIFICATION_REQUIRED'
    );
  }
}

/**
 * Returns true strictly when an order is marked paid AND has authoritative proof:
 * either verified client HMAC SHA-256 signature OR server-to-server Razorpay API
 * capture verification (validating status, order ID, amount, and currency).
 */
export function isOrderPaymentVerified(order) {
  return (
    order?.paymentStatus === 'paid' &&
    Boolean(
      order?.payment?.signatureVerified === true ||
        order?.payment?.gatewayCaptureVerified === true
    )
  );
}

/**
 * Reusable MongoDB aggregation boolean expression matching authoritative paid verification.
 */
export const VERIFIED_PAYMENT_MONGO_EXPR = Object.freeze({
  $and: [
    { $eq: ['$paymentStatus', 'paid'] },
    {
      $or: [
        { $eq: ['$payment.signatureVerified', true] },
        { $eq: ['$payment.gatewayCaptureVerified', true] },
      ],
    },
  ],
});

/**
 * Reusable MongoDB $match filter matching authoritative paid verification.
 */
export const VERIFIED_PAYMENT_MATCH = Object.freeze({
  paymentStatus: 'paid',
  $or: [
    { 'payment.signatureVerified': true },
    { 'payment.gatewayCaptureVerified': true },
  ],
});

/**
 * Guards order fulfillment transitions.
 * Orders with an unresolved `fulfillmentIssue` cannot move to `confirmed` automatically.
 */
export function assertOrderTransition(from, to, { fulfillmentIssue = '' } = {}) {
  if (!canTransitionOrder(from, to)) {
    throw new ApiError(
      409,
      `Invalid order state transition from "${from}" to "${to}"`,
      'INVALID_ORDER_TRANSITION'
    );
  }
  if (from === 'pending' && to === 'confirmed' && fulfillmentIssue) {
    throw new ApiError(
      409,
      'Order has an unresolved inventory fulfillment issue and cannot be confirmed automatically',
      'UNRESOLVED_FULFILLMENT_ISSUE'
    );
  }
}
