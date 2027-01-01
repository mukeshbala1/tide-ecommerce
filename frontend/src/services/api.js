const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api'
).replace(/\/+$/, '');

export class ApiClientError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', details = undefined } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem('tide_access_token') || '';
  } catch {
    return '';
  }
}

/**
 * Shared HTTP client targeting the real TIDE Express API.
 */
export async function apiRequest(path, { method = 'GET', body, token, signal } = {}) {
  const authToken = token !== undefined ? token : getStoredToken();
  const headers = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    throw new ApiClientError(
      err?.name === 'AbortError'
        ? 'Request cancelled'
        : 'Unable to reach the server. Please check your connection.',
      { status: 0, code: err?.name === 'AbortError' ? 'ABORTED' : 'NETWORK_ERROR' }
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || payload?.success === false) {
    const errObj = payload?.error || {};
    throw new ApiClientError(
      errObj.message || `Request failed with status ${response.status}`,
      {
        status: response.status,
        code: errObj.code || 'API_ERROR',
        details: errObj.details,
      }
    );
  }

  return payload?.data ?? payload;
}

export { API_BASE_URL };
