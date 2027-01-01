import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/authService';

const TOKEN_STORAGE_KEY = 'tide_access_token';
const AuthContext = createContext(null);

function readStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function writeStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage write failures (e.g., restricted browsing contexts)
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => readStoredToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    writeStoredToken('');
    setToken('');
    setUser(null);
  }, []);

  // Restore authenticated session strictly from live backend /api/auth/me
  useEffect(() => {
    let active = true;
    const stored = readStoredToken();

    if (!stored) {
      setLoading(false);
      return undefined;
    }

    authService
      .me(stored)
      .then((data) => {
        if (!active) return;
        setToken(stored);
        setUser(data.user || null);
      })
      .catch(() => {
        if (!active) return;
        clearSession();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(async ({ email, password }) => {
    const data = await authService.login({ email, password });
    writeStoredToken(data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async ({ name, email, password }) => {
    const data = await authService.register({ name, email, password });
    writeStoredToken(data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const refreshProfile = useCallback(async () => {
    const current = readStoredToken();
    if (!current) {
      clearSession();
      return null;
    }
    const data = await authService.me(current);
    setUser(data.user);
    return data.user;
  }, [clearSession]);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user && token),
      isAdmin: user?.role === 'admin',
      isSales: user?.role === 'sales',
      canManageProducts: user?.role === 'admin' || user?.role === 'sales',
      login,
      register,
      logout,
      refreshProfile,
    }),
    [user, token, loading, login, register, logout, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
