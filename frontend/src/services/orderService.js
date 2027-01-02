import { apiRequest } from './api';

export const orderService = {
  createCheckoutOrder(shippingAddress, checkoutAttemptId, options = {}) {
    const body = checkoutAttemptId
      ? { shippingAddress, checkoutAttemptId }
      : { shippingAddress };
    return apiRequest('/payments/razorpay/order', {
      method: 'POST',
      body,
      ...options,
    });
  },

  verifyPayment(payload, options = {}) {
    return apiRequest('/payments/razorpay/verify', {
      method: 'POST',
      body: payload,
      ...options,
    });
  },

  recordFailure(payload, options = {}) {
    return apiRequest('/payments/razorpay/failed', {
      method: 'POST',
      body: payload,
      ...options,
    });
  },

  reconcileOrder(orderId, options = {}) {
    return apiRequest(`/payments/razorpay/reconcile/${orderId}`, {
      method: 'POST',
      ...options,
    });
  },

  listMine({ page = 1, limit = 10 } = {}, options = {}) {
    return apiRequest(`/orders/mine?page=${page}&limit=${limit}`, options);
  },

  getById(id, options = {}) {
    return apiRequest(`/orders/${id}`, options);
  },
};
