import { apiRequest } from './api';

export const wishlistService = {
  get(options = {}) {
    return apiRequest('/wishlist', options);
  },

  add(productId, options = {}) {
    return apiRequest(`/wishlist/items/${productId}`, {
      method: 'POST',
      ...options,
    });
  },

  remove(productId, options = {}) {
    return apiRequest(`/wishlist/items/${productId}`, {
      method: 'DELETE',
      ...options,
    });
  },
};
