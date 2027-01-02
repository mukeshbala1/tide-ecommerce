import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatPaiseToINR } from '../services/productService';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function CartPage() {
  useDocumentTitle('Shopping Cart');
  const {
    items,
    totalQuantity,
    subtotalPaise,
    hasUnavailableItems,
    hasStockIssues,
    canCheckout,
    loading,
    error,
    clearing,
    isBusy,
    updateQuantity,
    removeItem,
    clearCart,
    refreshCart,
  } = useCart();
  const toast = useToast();

  const handleQtyChange = async (item, nextQty) => {
    if (nextQty < 1) return;
    try {
      await updateQuantity(item.productId, nextQty);
    } catch (err) {
      toast.error('Quantity update failed', err?.message || 'Please try again.');
    }
  };

  const handleRemove = async (item) => {
    try {
      const updated = await removeItem(item.productId);
      if (!updated) return;
      toast.info('Removed from cart', item.product?.name || 'Item removed');
    } catch (err) {
      toast.error('Could not remove item', err?.message || 'Please try again.');
    }
  };

  const handleClear = async () => {
    try {
      const updated = await clearCart();
      if (!updated) return;
      toast.info('Cart cleared', 'All items have been removed from your cart.');
    } catch (err) {
      toast.error('Could not clear cart', err?.message || 'Please try again.');
    }
  };

  return (
    <div className="tide-container py-8 lg:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-caption font-semibold uppercase tracking-widest text-tide-accent-hover">
            Your Bag
          </p>
          <h1 className="font-display text-page text-tide-text mt-1">Shopping Cart</h1>
          <p className="text-supporting text-tide-muted mt-1">
            {loading
              ? 'Syncing cart with live prices...'
              : `${totalQuantity} item${totalQuantity === 1 ? '' : 's'} in your cart`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {items.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              loading={clearing}
              className="text-tide-danger hover:bg-tide-danger-soft"
              leftIcon={!clearing ? <Trash2 className="h-4 w-4" /> : undefined}
              onClick={handleClear}
            >
              Clear Cart
            </Button>
          )}
          <Link to="/products">
            <Button variant="outline" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Continue Shopping
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <ErrorState
          title="Could not load cart"
          message={error}
          onRetry={refreshCart}
          className="mb-6"
        />
      )}

      {!loading && (hasUnavailableItems || hasStockIssues) && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-lg bg-tide-danger-soft border border-tide-danger-border flex items-start gap-3"
        >
          <AlertTriangle className="h-5 w-5 text-tide-danger shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-supporting text-tide-danger">
            <p className="font-semibold">Action needed before checkout</p>
            <p className="text-tide-text/80 mt-0.5">
              One or more items became unavailable or exceed current stock. Adjust quantities
              or remove flagged items to continue.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8">
          <div className="flex flex-col gap-4">
            {[1, 2].map((n) => (
              <Card key={n} className="flex gap-4 items-center">
                <Skeleton className="h-24 w-24 rounded-md shrink-0" />
                <div className="flex-1 flex flex-col gap-2">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/3" />
                </div>
              </Card>
            ))}
          </div>
          <Skeleton className="h-64 w-full rounded-lg" />
        </div>
      ) : !error && items.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" aria-hidden="true" />}
          title="Your cart is empty"
          description="Browse our collection and add your favourite gear to get started."
          action={
            <Link to="/products">
              <Button variant="primary">Shop Collection</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8 items-start">
          {/* Cart Line Items */}
          <div className="flex flex-col gap-4 min-w-0">
            {items.map((item) => {
              const product = item.product;
              const imgUrl = product?.images?.[0]?.url;
              const busy = isBusy(item.productId);
              const maxAllowed = Math.min(item.stock, 99);

              return (
                <Card key={item.productId} className="p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row gap-4">
                    {/* Thumbnail */}
                    <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-md bg-tide-bg border border-tide-border overflow-hidden shrink-0">
                      {imgUrl && item.available ? (
                        <Link to={`/products/${product.id}`} className="block w-full h-full">
                          <img
                            src={imgUrl}
                            alt={product.name}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </Link>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-tide-muted">
                          <Package className="h-8 w-8" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    {/* Details */}
                    <div className="flex-1 min-w-0 flex flex-col gap-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          {product && item.available ? (
                            <Link
                              to={`/products/${product.id}`}
                              className="font-display text-card text-tide-text hover:text-tide-secondary transition-colors block truncate"
                            >
                              {product.name}
                            </Link>
                          ) : (
                            <p className="font-display text-card text-tide-text">
                              {product?.name || 'Removed product'}
                            </p>
                          )}
                          {product && (
                            <p className="text-caption uppercase tracking-wider text-tide-muted mt-0.5">
                              {product.category}
                            </p>
                          )}
                        </div>

                        <span className="font-display text-body font-bold text-tide-secondary whitespace-nowrap">
                          {item.available && item.inStock
                            ? formatPaiseToINR(item.lineTotalPaise)
                            : '—'}
                        </span>
                      </div>

                      {item.issue && (
                        <div>
                          <Badge variant="danger">
                            {item.issue === 'removed'
                              ? 'Removed from catalog'
                              : item.issue === 'inactive'
                              ? 'No longer available'
                              : item.issue === 'out_of_stock'
                              ? 'Out of stock'
                              : `Only ${item.stock} available`}
                          </Badge>
                        </div>
                      )}

                      {item.available && (
                        <p className="text-supporting text-tide-muted">
                          Unit price:{' '}
                          <span className="font-medium text-tide-text">
                            {formatPaiseToINR(item.unitPricePaise)}
                          </span>
                        </p>
                      )}

                      {/* Controls */}
                      <div className="mt-auto pt-2 flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center rounded-md border border-tide-border bg-tide-surface">
                          <button
                            type="button"
                            aria-label={`Decrease quantity for ${product?.name || 'item'}`}
                            disabled={busy || !item.available || !item.inStock || item.quantity <= 1}
                            onClick={() => handleQtyChange(item, item.quantity - 1)}
                            className="h-9 w-9 inline-flex items-center justify-center text-tide-secondary hover:bg-tide-bg disabled:opacity-40 transition-colors"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span
                            className="w-10 text-center text-supporting font-semibold text-tide-text select-none"
                            data-testid={`cart-qty-${item.productId}`}
                          >
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity for ${product?.name || 'item'}`}
                            disabled={
                              busy || !item.available || !item.inStock || item.quantity >= maxAllowed
                            }
                            onClick={() => handleQtyChange(item, item.quantity + 1)}
                            className="h-9 w-9 inline-flex items-center justify-center text-tide-secondary hover:bg-tide-bg disabled:opacity-40 transition-colors"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRemove(item)}
                          className="inline-flex items-center gap-1.5 text-supporting font-medium text-tide-danger hover:underline disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Order Summary */}
          <Card className="p-6 lg:sticky lg:top-24 flex flex-col gap-5">
            <h2 className="font-display text-card text-tide-text">Order Summary</h2>

            <div className="flex flex-col gap-3 text-supporting border-b border-tide-border pb-4">
              <div className="flex items-center justify-between text-tide-muted">
                <span>Total items</span>
                <span className="font-medium text-tide-text">{totalQuantity}</span>
              </div>
              <div className="flex items-center justify-between text-tide-muted">
                <span>Subtotal (live DB prices)</span>
                <span className="font-semibold text-tide-text" data-testid="cart-subtotal">
                  {formatPaiseToINR(subtotalPaise)}
                </span>
              </div>
              <div className="flex items-center justify-between text-tide-muted">
                <span>Shipping</span>
                <span className="text-tide-accent-hover font-medium">Calculated at checkout</span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="font-display text-card text-tide-text">Estimated Total</span>
              <span className="font-display text-card font-bold text-tide-secondary">
                {formatPaiseToINR(subtotalPaise)}
              </span>
            </div>

            <Button
              variant="primary"
              size="lg"
              className="w-full"
              disabled={!canCheckout}
              leftIcon={<Lock className="h-4 w-4" />}
              onClick={() =>
                toast.info(
                  'Checkout — Coming in Phase 6',
                  'Razorpay Test Mode order creation and HMAC signature verification arrive in Phase 6.'
                )
              }
            >
              Proceed to Checkout (Phase 6)
            </Button>

            <p className="text-caption text-tide-muted text-center">
              Prices and stock are always re-verified on the backend before payment.
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
