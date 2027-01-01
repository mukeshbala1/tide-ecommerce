import { apiRequest } from './api';

export const PRODUCT_CATEGORIES = [
  'Headphones',
  'Earbuds',
  'Smartwatches',
  'Speakers',
  'Accessories',
  'Backpacks',
];

/**
 * Formats integer paise to INR currency string (e.g. 1299900 -> "₹12,999.00").
 */
export function formatPaiseToINR(pricePaise) {
  const rupees = Number.isInteger(pricePaise) ? pricePaise / 100 : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

/**
 * Converts a rupee input string/number safely into integer paise.
 */
export function rupeesToPaise(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return NaN;
  return Math.round(parsed * 100);
}

function toQueryString(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      search.set(key, String(val));
    }
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const productService = {
  listPublic(params = {}, options = {}) {
    return apiRequest(`/products${toQueryString(params)}`, options);
  },

  listMine(params = {}, options = {}) {
    return apiRequest(`/products/mine/list${toQueryString(params)}`, options);
  },

  getById(id, options = {}) {
    return apiRequest(`/products/${id}`, options);
  },

  create(payload, options = {}) {
    return apiRequest('/products', { method: 'POST', body: payload, ...options });
  },

  update(id, payload, options = {}) {
    return apiRequest(`/products/${id}`, { method: 'PATCH', body: payload, ...options });
  },

  remove(id, options = {}) {
    return apiRequest(`/products/${id}`, { method: 'DELETE', ...options });
  },
};
