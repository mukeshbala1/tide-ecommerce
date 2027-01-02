import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import { cartService } from '../services/cartService';

const EMPTY_CART = {
  items: [],
  itemCount: 0,
  totalQuantity: 0,
  subtotalPaise: 0,
  subtotalRupees: '0.00',
  currency: 'INR',
  hasUnavailableItems: false,
  hasStockIssues: false,
  canCheckout: false,
};

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user, token, isAuthenticated } = useAuth();
  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [clearing, setClearing] = useState(false);
  const [busyIds, setBusyIds] = useState(() => new Set());

  const epochRef = useRef(0);
  const activeUserId = user?.id || '';

  const markBusy = useCallback((id, busy) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated || !token) {
      setCart(EMPTY_CART);
      setError('');
      return EMPTY_CART;
    }

    const requestEpoch = epochRef.current;
    setLoading(true);
    setError('');
    try {
      const data = await cartService.get({ token });
      if (epochRef.current === requestEpoch) {
        setCart(data || EMPTY_CART);
      }
      return data;
    } catch (err) {
      if (epochRef.current === requestEpoch) {
        setError(err?.message || 'Unable to load shopping cart.');
      }
      throw err;
    } finally {
      if (epochRef.current === requestEpoch) {
        setLoading(false);
      }
    }
  }, [isAuthenticated, token]);

  // Clear immediately on user switch or logout to prevent stale cross-user leakage
  useEffect(() => {
    epochRef.current += 1;
    setBusyIds(new Set());
    setClearing(false);
    setError('');

    if (!isAuthenticated || !token || !activeUserId) {
      setCart(EMPTY_CART);
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    const requestEpoch = epochRef.current;
    setLoading(true);

    cartService
      .get({ token, signal: controller.signal })
      .then((data) => {
        if (epochRef.current === requestEpoch && !controller.signal.aborted) {
          setCart(data || EMPTY_CART);
        }
      })
      .catch((err) => {
        if (err?.code === 'ABORTED') return;
        if (epochRef.current === requestEpoch) {
          setError(err?.message || 'Unable to load shopping cart.');
        }
      })
      .finally(() => {
        if (epochRef.current === requestEpoch && !controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [isAuthenticated, token, activeUserId]);

  const addItem = useCallback(
    async (productId, quantity = 1) => {
      if (!token || busyIds.has(productId)) return null;
      const requestEpoch = epochRef.current;
      markBusy(productId, true);
      try {
        const data = await cartService.addItem({ productId, quantity }, { token });
        if (epochRef.current === requestEpoch) setCart(data);
        return data;
      } finally {
        markBusy(productId, false);
      }
    },
    [token, busyIds, markBusy]
  );

  const updateQuantity = useCallback(
    async (productId, quantity) => {
      if (!token || busyIds.has(productId)) return null;
      const requestEpoch = epochRef.current;
      markBusy(productId, true);
      try {
        const data = await cartService.updateQuantity(productId, quantity, { token });
        if (epochRef.current === requestEpoch) setCart(data);
        return data;
      } finally {
        markBusy(productId, false);
      }
    },
    [token, busyIds, markBusy]
  );

  const removeItem = useCallback(
    async (productId) => {
      if (!token || busyIds.has(productId)) return null;
      const requestEpoch = epochRef.current;
      markBusy(productId, true);
      try {
        const data = await cartService.removeItem(productId, { token });
        if (epochRef.current === requestEpoch) setCart(data);
        return data;
      } finally {
        markBusy(productId, false);
      }
    },
    [token, busyIds, markBusy]
  );

  const clearCart = useCallback(async () => {
    if (!token || clearing) return null;
    const requestEpoch = epochRef.current;
    setClearing(true);
    try {
      const data = await cartService.clear({ token });
      if (epochRef.current === requestEpoch) setCart(data);
      return data;
    } finally {
      setClearing(false);
    }
  }, [token, clearing]);

  const value = useMemo(
    () => ({
      ...cart,
      loading,
      error,
      clearing,
      isBusy: (id) => busyIds.has(id),
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      refreshCart,
    }),
    [cart, loading, error, clearing, busyIds, addItem, updateQuantity, removeItem, clearCart, refreshCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within CartProvider');
  }
  return ctx;
}
