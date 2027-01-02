import React, {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import { cartService } from '../services/cartService';
import { createAsyncResourceCoordinator } from './asyncStateCoordinator';

const CLEAR_LOCK_KEY = '__tide_cart_clear__';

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
  const [busyIds, setBusyIds] = useState(() => new Set());

  const activeUserId = user?.id || '';
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const coordinatorRef = useRef(null);
  if (!coordinatorRef.current) {
    coordinatorRef.current = createAsyncResourceCoordinator({
      emptyState: EMPTY_CART,
      exclusiveKey: CLEAR_LOCK_KEY,
      onStateChange: setCart,
      onBusyChange: setBusyIds,
      onLoadingChange: setLoading,
      onErrorChange: setError,
    });
  }

  // Synchronously wipe state, locks, queued mutations & in-flight GET on switch/logout
  useLayoutEffect(() => {
    const coordinator = coordinatorRef.current;
    coordinator.resetSession(EMPTY_CART);

    if (!isAuthenticated || !token || !activeUserId) {
      return undefined;
    }

    coordinator
      .load(({ signal }) => cartService.get({ token, signal }))
      .catch(() => {});

    return () => {
      coordinator.resetSession(EMPTY_CART);
    };
  }, [isAuthenticated, token, activeUserId]);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated || !tokenRef.current) {
      coordinatorRef.current.resetSession(EMPTY_CART);
      return EMPTY_CART;
    }
    const result = await coordinatorRef.current.load(({ signal }) =>
      cartService.get({ token: tokenRef.current, signal })
    );
    return result.applied ? result.data : null;
  }, [isAuthenticated]);

  const addItem = useCallback(async (productId, quantity = 1) => {
    const activeToken = tokenRef.current;
    if (!activeToken) return null;
    const result = await coordinatorRef.current.runMutation(productId, () =>
      cartService.addItem({ productId, quantity }, { token: activeToken })
    );
    return result.applied ? result.data : null;
  }, []);

  const updateQuantity = useCallback(async (productId, quantity) => {
    const activeToken = tokenRef.current;
    if (!activeToken) return null;
    const result = await coordinatorRef.current.runMutation(productId, () =>
      cartService.updateQuantity(productId, quantity, { token: activeToken })
    );
    return result.applied ? result.data : null;
  }, []);

  const removeItem = useCallback(async (productId) => {
    const activeToken = tokenRef.current;
    if (!activeToken) return null;
    const result = await coordinatorRef.current.runMutation(productId, () =>
      cartService.removeItem(productId, { token: activeToken })
    );
    return result.applied ? result.data : null;
  }, []);

  const clearCart = useCallback(async () => {
    const activeToken = tokenRef.current;
    if (!activeToken) return null;
    const result = await coordinatorRef.current.runMutation(CLEAR_LOCK_KEY, () =>
      cartService.clear({ token: activeToken })
    );
    return result.applied ? result.data : null;
  }, []);

  const clearing = busyIds.has(CLEAR_LOCK_KEY);

  const value = useMemo(
    () => ({
      ...cart,
      loading,
      error,
      clearing,
      isBusy: (id) => busyIds.has(CLEAR_LOCK_KEY) || busyIds.has(id),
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
