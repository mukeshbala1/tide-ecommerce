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
import { wishlistService } from '../services/wishlistService';
import { createAsyncResourceCoordinator } from './asyncStateCoordinator';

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

  const activeUserId = user?.id || '';
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const idSetRef = useRef(new Set());
  const coordinatorRef = useRef(null);
  if (!coordinatorRef.current) {
    coordinatorRef.current = createAsyncResourceCoordinator({
      emptyState: EMPTY_WISHLIST,
      onStateChange: (next) => {
        idSetRef.current = new Set(next.productIds || []);
        setWishlist(next);
      },
      onBusyChange: setBusyIds,
      onLoadingChange: setLoading,
      onErrorChange: setError,
    });
  }

  // Synchronously reset session state, locks, queued mutations & in-flight GET on switch/logout
  useLayoutEffect(() => {
    const coordinator = coordinatorRef.current;
    coordinator.resetSession(EMPTY_WISHLIST);

    if (!isAuthenticated || !token || !activeUserId) {
      return undefined;
    }

    coordinator
      .load(({ signal }) => wishlistService.get({ token, signal }))
      .catch(() => {});

    return () => {
      coordinator.resetSession(EMPTY_WISHLIST);
    };
  }, [isAuthenticated, token, activeUserId]);

  const refreshWishlist = useCallback(async () => {
    if (!isAuthenticated || !tokenRef.current) {
      coordinatorRef.current.resetSession(EMPTY_WISHLIST);
      return EMPTY_WISHLIST;
    }
    const result = await coordinatorRef.current.load(({ signal }) =>
      wishlistService.get({ token: tokenRef.current, signal })
    );
    return result.applied ? result.data : null;
  }, [isAuthenticated]);

  const idSet = useMemo(() => new Set(wishlist.productIds || []), [wishlist.productIds]);

  const isWishlisted = useCallback((productId) => idSet.has(productId), [idSet]);

  const addItem = useCallback(async (productId) => {
    const activeToken = tokenRef.current;
    if (!activeToken) return null;
    const result = await coordinatorRef.current.runMutation(productId, () =>
      wishlistService.add(productId, { token: activeToken })
    );
    return result.applied ? result.data : null;
  }, []);

  const removeItem = useCallback(async (productId) => {
    const activeToken = tokenRef.current;
    if (!activeToken) return null;
    const result = await coordinatorRef.current.runMutation(productId, () =>
      wishlistService.remove(productId, { token: activeToken })
    );
    return result.applied ? result.data : null;
  }, []);

  // Re-evaluate whether to add or remove INSIDE the serialized mutation queue
  // using the freshest server-confirmed productIds set to prevent out-of-order toggles.
  const toggleItem = useCallback(async (productId) => {
    const activeToken = tokenRef.current;
    if (!activeToken) return { status: 'unauthenticated', added: false };

    let intendedAdd = false;
    const result = await coordinatorRef.current.runMutation(productId, () => {
      intendedAdd = !idSetRef.current.has(productId);
      return intendedAdd
        ? wishlistService.add(productId, { token: activeToken })
        : wishlistService.remove(productId, { token: activeToken });
    });

    if (result.skipped) return { status: 'skipped', added: idSetRef.current.has(productId) };
    if (result.stale) return { status: 'stale', added: false };
    return { status: 'ok', added: intendedAdd };
  }, []);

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
    [
      wishlist,
      loading,
      error,
      isWishlisted,
      busyIds,
      addItem,
      removeItem,
      toggleItem,
      refreshWishlist,
    ]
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
