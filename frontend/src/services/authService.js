import { apiRequest } from './api';

export const authService = {
  register({ name, email, password }) {
    return apiRequest('/auth/register', {
      method: 'POST',
      token: '',
      body: { name, email, password },
    });
  },

  login({ email, password }) {
    return apiRequest('/auth/login', {
      method: 'POST',
      token: '',
      body: { email, password },
    });
  },

  me(token) {
    return apiRequest('/auth/me', {
      method: 'GET',
      token,
    });
  },
};
