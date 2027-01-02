import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, Search, ShoppingBag } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
} from '../../components/ui';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  ReconciliationBadge,
} from '../../components/dashboard/OrderStatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { dashboardService } from '../../services/dashboardService';
import { formatPaiseToINR } from '../../services/productService';

const PAYMENT_FILTERS = [
  { value: '', label: 'All Payment States' },
  { value: 'paid', label: 'Paid' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
];

const ORDER_FILTERS = [
  { value: '', label: 'All Order States' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'processing', label: 'Processing' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function SalesOrdersPage() {
  useDocumentTitle('Relevant Orders — Sales');
  const { token } = useAuth();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [searchInput, setSearchInput] = useState('');
  const debouncedQuery = useDebounce(searchInput, 300);
  const [paymentStatus, setPaymentStatus] = useState('');
  const [orderStatus, setOrderStatus] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await dashboardService.listSalesOrders(
        { q: debouncedQuery, paymentStatus, orderStatus, page, limit: 10 },
        { token }
      );
      setOrders(data.orders || []);
      setPagination(data.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err?.message || 'Unable to load relevant orders.');
    } finally {
      setLoading(false);
    }
  }, [token, debouncedQuery, paymentStatus, orderStatus, page]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, paymentStatus, orderStatus]);

  return (
    <DashboardLayout
      mode="sales"
      title="Relevant Orders"
      subtitle="Shows only order lines belonging to your products and your attributable subtotal."
    >
      <Card className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <Input
          label="Search order #"
          placeholder="e.g. TIDE-2027-..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
        />
        <Select
          label="Payment Status"
          value={paymentStatus}
          onChange={(e) => setPaymentStatus(e.target.value)}
          options={PAYMENT_FILTERS}
        />
        <Select
          label="Order Status"
          value={orderStatus}
          onChange={(e) => setOrderStatus(e.target.value)}
          options={ORDER_FILTERS}
        />
      </Card>

      {error && (
        <ErrorState
          title="Could not load orders"
          message={error}
          onRetry={loadOrders}
        />
      )}

      {loading ? (
        <div className="flex flex-col gap-4">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-36 w-full rounded-xl" />
          ))}
        </div>
      ) : !orders.length ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="No relevant orders found"
          description="Only orders containing your owned products appear in this view."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {orders.map((order) => (
            <Card key={order.id} className="p-5 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-tide-border">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-supporting font-semibold text-tide-secondary">
                    {order.orderNumber}
                  </span>
                  <PaymentStatusBadge status={order.paymentStatus} />
                  <OrderStatusBadge status={order.orderStatus} />
                  {order.needsReconciliation && <ReconciliationBadge />}
                </div>
                <span className="text-caption text-tide-muted whitespace-nowrap">
                  {new Date(order.createdAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {(order.items || []).map((item, idx) => (
                  <div
                    key={`${item.product}-${idx}`}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg bg-tide-bg border border-tide-border"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.imageSnapshot && (
                        <img
                          src={item.imageSnapshot}
                          alt={item.nameSnapshot}
                          className="h-12 w-12 rounded-md object-cover border border-tide-border shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-supporting font-medium text-tide-text truncate">
                          {item.nameSnapshot}
                        </p>
                        <p className="text-caption text-tide-muted">
                          Qty {item.quantity} × {formatPaiseToINR(item.unitPricePaise)}
                        </p>
                      </div>
                    </div>
                    <span className="font-semibold text-tide-secondary tabular-nums whitespace-nowrap">
                      {formatPaiseToINR(item.lineTotalPaise)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-tide-border">
                <p className="text-caption text-tide-muted inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Shipping region: {order.shippingRegion?.city}, {order.shippingRegion?.state}{' '}
                  {order.shippingRegion?.postalCode}
                </p>
                <div className="text-left sm:text-right">
                  <span className="text-caption text-tide-muted mr-2">
                    My Subtotal ({order.sellerUnits} unit{order.sellerUnits === 1 ? '' : 's'})
                  </span>
                  <span className="font-display font-bold text-card text-tide-secondary tabular-nums">
                    {formatPaiseToINR(order.sellerSubtotalPaise)}
                  </span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <p className="text-caption text-tide-muted">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} orders)
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
