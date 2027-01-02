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
import { wishlistService } from '../services/wishlistService';

const EMPTY_WISHLIST = {
  items: [],
  itemCount: 0,
  availableCount: 0,
  unavailableCount: 0,
  productIds: [],
};

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { user, token, isAuthenticated } = useAuth();
  const [wishlist, setWishlist] = useState(EMPTY_WISHLIST);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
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

  const refreshWishlist = useCallback(async () => {
    if (!isAuthenticated || !token) {
      setWishlist(EMPTY_WISHLIST);
      setError('');
      return EMPTY_WISHLIST;
    }

    const requestEpoch = epochRef.current;
    setLoading(true);
    setError('');
    try {
      const data = await wishlistService.get({ token });
      if (epochRef.current === requestEpoch) {
        setWishlist(data || EMPTY_WISHLIST);
      }
      return data;
    } catch (err) {
      if (epochRef.current === requestEpoch) {
        setError(err?.message || 'Unable to load wishlist.');
      }
      throw err;
    } finally {
      if (epochRef.current === requestEpoch) {
        setLoading(false);
      }
    }
  }, [isAuthenticated, token]);

  // Reset immediately on user change or logout to prevent cross-user leakage
  useEffect(() => {
    epochRef.current += 1;
    setBusyIds(new Set());
    setError('');

    if (!isAuthenticated || !token || !activeUserId) {
      setWishlist(EMPTY_WISHLIST);
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    const requestEpoch = epochRef.current;
    setLoading(true);

    wishlistService
      .get({ token, signal: controller.signal })
      .then((data) => {
        if (epochRef.current === requestEpoch && !controller.signal.aborted) {
          setWishlist(data || EMPTY_WISHLIST);
        }
      })
      .catch((err) => {
        if (err?.code === 'ABORTED') return;
        if (epochRef.current === requestEpoch) {
          setError(err?.message || 'Unable to load wishlist.');
        }
      })
      .finally(() => {
        if (epochRef.current === requestEpoch && !controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [isAuthenticated, token, activeUserId]);

  const idSet = useMemo(() => new Set(wishlist.productIds || []), [wishlist.productIds]);

  const isWishlisted = useCallback((productId) => idSet.has(productId), [idSet]);

  const addItem = useCallback(
    async (productId) => {
      if (!token || busyIds.has(productId)) return null;
      const requestEpoch = epochRef.current;
      markBusy(productId, true);
      try {
        const data = await wishlistService.add(productId, { token });
        if (epochRef.current === requestEpoch) setWishlist(data);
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
        const data = await wishlistService.remove(productId, { token });
        if (epochRef.current === requestEpoch) setWishlist(data);
        return data;
      } finally {
        markBusy(productId, false);
      }
    },
    [token, busyIds, markBusy]
  );

  const toggleItem = useCallback(
    async (productId) => {
      if (idSet.has(productId)) {
        await removeItem(productId);
        return false;
      }
      await addItem(productId);
      return true;
    },
    [idSet, addItem, removeItem]
  );

  const value = useMemo(
    () => ({
      items: wishlist.items,
      itemCount: wishlist.itemCount,
      availableCount: wishlist.availableCount,
      unavailableCount: wishlist.unavailableCount,
      loading,
      error,
      isWishlisted,
      isBusy: (id) => busyIds.has(id),
      addItem,
      removeItem,
      toggleItem,
      refreshWishlist,
    }),
    [wishlist, loading, error, isWishlisted, busyIds, addItem, removeItem, toggleItem, refreshWishlist]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error('useWishlist must be used within WishlistProvider');
  }
  return ctx;
}
