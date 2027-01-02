import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Package,
  ShoppingBag,
} from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { orderService } from '../services/orderService';
import { formatPaiseToINR } from '../services/productService';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

function paymentBadgeVariant(status) {
  if (status === 'paid') return 'teal';
  if (status === 'failed') return 'danger';
  return 'neutral';
}

function orderBadgeVariant(status) {
  if (status === 'confirmed' || status === 'delivered') return 'accent';
  if (status === 'cancelled') return 'danger';
  return 'neutral';
}

export function OrdersPage() {
  useDocumentTitle('My Orders');
  const { token } = useAuth();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');

    orderService
      .listMine({ page, limit: 10 }, { token, signal: controller.signal })
      .then((data) => {
        setOrders(data.orders || []);
        setPagination(data.pagination || { page, limit: 10, total: 0, totalPages: 1 });
      })
      .catch((err) => {
        if (err?.code === 'ABORTED') return;
        setError(err?.message || 'Unable to load your order history.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [token, page, retryCount]);

  return (
    <div className="tide-container py-8 lg:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-caption font-semibold uppercase tracking-widest text-tide-accent-hover">
            Account History
          </p>
          <h1 className="font-display text-page text-tide-text mt-1">My Orders</h1>
          <p className="text-supporting text-tide-muted mt-1">
            {loading
              ? 'Loading orders...'
              : `${pagination.total} order${pagination.total === 1 ? '' : 's'} placed`}
          </p>
        </div>
        <Link to="/products">
          <Button variant="outline" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
            Continue Shopping
          </Button>
        </Link>
      </div>

      {error && (
        <ErrorState
          title="Could not load orders"
          message={error}
          onRetry={() => setRetryCount((n) => n + 1)}
          className="mb-6"
        />
      )}

      {loading ? (
        <div className="flex flex-col gap-4">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-36 w-full rounded-lg" />
          ))}
        </div>
      ) : !error && orders.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" aria-hidden="true" />}
          title="No orders yet"
          description="Once you complete checkout, your confirmed orders and receipts will appear here."
          action={
            <Link to="/products">
              <Button variant="primary">Shop Collection</Button>
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {orders.map((order) => (
            <Card key={order.id} interactive className="p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-tide-border">
                <div>
                  <p className="font-display font-bold text-card text-tide-secondary">
                    {order.orderNumber}
                  </p>
                  <p className="text-caption text-tide-muted mt-0.5">
                    {new Date(order.createdAt).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={paymentBadgeVariant(order.paymentStatus)} className="capitalize">
                    Payment: {order.paymentStatus}
                  </Badge>
                  <Badge variant={orderBadgeVariant(order.orderStatus)} className="capitalize">
                    {order.orderStatus}
                  </Badge>
                </div>
              </div>

              <div className="py-4 flex flex-wrap items-center gap-3">
                {order.items.slice(0, 4).map((item, idx) => (
                  <div
                    key={`${order.id}-${item.product}-${idx}`}
                    className="flex items-center gap-2 bg-tide-bg rounded-md p-2 pr-3 border border-tide-border"
                  >
                    {item.imageSnapshot ? (
                      <img
                        src={item.imageSnapshot}
                        alt={item.nameSnapshot}
                        loading="lazy"
                        className="h-10 w-10 rounded object-cover shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded bg-tide-surface flex items-center justify-center text-tide-muted shrink-0">
                        <Package className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-caption font-medium text-tide-text truncate max-w-[160px]">
                        {item.nameSnapshot}
                      </p>
                      <p className="text-[11px] text-tide-muted">Qty {item.quantity}</p>
                    </div>
                  </div>
                ))}
                {order.items.length > 4 && (
                  <span className="text-caption text-tide-muted">
                    +{order.items.length - 4} more
                  </span>
                )}
              </div>

              <div className="pt-4 border-t border-tide-border flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-caption text-tide-muted block">Total Amount</span>
                  <span className="font-display font-bold text-body text-tide-secondary">
                    {formatPaiseToINR(order.totalAmountPaise)}
                  </span>
                </div>
                <Link to={`/orders/${order.id}`}>
                  <Button
                    variant="outline"
                    size="sm"
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    View Order Details
                  </Button>
                </Link>
              </div>
            </Card>
          ))}

          {pagination.totalPages > 1 && (
            <nav
              aria-label="Order pagination"
              className="flex flex-wrap items-center justify-between gap-4 pt-4"
            >
              <p className="text-supporting text-tide-muted">
                Page <span className="font-semibold text-tide-text">{pagination.page}</span> of{' '}
                <span className="font-semibold text-tide-text">{pagination.totalPages}</span>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  leftIcon={<ChevronLeft className="h-4 w-4" />}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  rightIcon={<ChevronRight className="h-4 w-4" />}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
