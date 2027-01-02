import { apiRequest } from './api';

function buildQuery(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      sp.set(key, String(value).trim());
    }
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export const dashboardService = {
  getAdminStats(options = {}) {
    return apiRequest('/stats/admin', options);
  },

  getSalesStats(options = {}) {
    return apiRequest('/stats/sales', options);
  },

  listUsers(params = {}, options = {}) {
    return apiRequest(`/users${buildQuery(params)}`, options);
  },

  updateUserRole(userId, role, options = {}) {
    return apiRequest(`/users/${userId}/role`, {
      method: 'PATCH',
      body: { role },
      ...options,
    });
  },

  listAdminOrders(params = {}, options = {}) {
    return apiRequest(`/orders${buildQuery(params)}`, options);
  },

  listSalesOrders(params = {}, options = {}) {
    return apiRequest(`/orders/sales${buildQuery(params)}`, options);
  },

  updateOrderStatus(orderId, orderStatus, options = {}) {
    return apiRequest(`/orders/${orderId}/status`, {
      method: 'PATCH',
      body: { orderStatus },
      ...options,
    });
  },
};
