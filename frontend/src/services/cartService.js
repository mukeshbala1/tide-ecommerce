import { apiRequest } from './api';

export const cartService = {
  get(options = {}) {
    return apiRequest('/cart', options);
  },

  addItem({ productId, quantity = 1 }, options = {}) {
    return apiRequest('/cart/items', {
      method: 'POST',
      body: { productId, quantity },
      ...options,
    });
  },

  updateQuantity(productId, quantity, options = {}) {
    return apiRequest(`/cart/items/${productId}`, {
      method: 'PATCH',
      body: { quantity },
      ...options,
    });
  },

  removeItem(productId, options = {}) {
    return apiRequest(`/cart/items/${productId}`, {
      method: 'DELETE',
      ...options,
    });
  },

  clear(options = {}) {
    return apiRequest('/cart', {
      method: 'DELETE',
      ...options,
    });
  },
};
