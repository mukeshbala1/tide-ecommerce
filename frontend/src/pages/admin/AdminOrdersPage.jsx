import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Eye, Search, ShieldCheck, ShoppingBag } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  ReconciliationBadge,
} from '../../components/dashboard/OrderStatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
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

const RECONCILIATION_FILTERS = [
  { value: '', label: 'All Orders' },
  { value: 'true', label: 'Reconciliation Required' },
  { value: 'false', label: 'No Issues' },
];

export function AdminOrdersPage() {
  useDocumentTitle('Order Management — Admin');
  const { token } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [searchInput, setSearchInput] = useState('');
  const debouncedQuery = useDebounce(searchInput, 300);
  const [paymentStatus, setPaymentStatus] = useState('');
  const [orderStatus, setOrderStatus] = useState('');
  const [reconciliation, setReconciliation] = useState(
    searchParams.get('reconciliation') || ''
  );
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await dashboardService.listAdminOrders(
        { q: debouncedQuery, paymentStatus, orderStatus, reconciliation, page, limit: 10 },
        { token }
      );
      setOrders(data.orders || []);
      setPagination(data.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err?.message || 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, [token, debouncedQuery, paymentStatus, orderStatus, reconciliation, page]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, paymentStatus, orderStatus, reconciliation]);

  const handleStatusUpdate = async (order, nextStatus) => {
    if (!nextStatus || nextStatus === order.orderStatus || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await dashboardService.updateOrderStatus(order.id, nextStatus, { token });
      toast.success(
        'Order status updated',
        `${order.orderNumber} moved to ${nextStatus}.`
      );
      setSelectedOrder(res.order);
      await loadOrders();
    } catch (err) {
      toast.error(
        'Status transition blocked',
        err?.message || 'Unable to update order fulfillment status.'
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <DashboardLayout
      mode="admin"
      title="Order Management"
      subtitle="Inspect customer orders, payment verification state, reconciliation alerts, and valid fulfillment transitions."
    >
      <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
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
        <Select
          label="Reconciliation"
          value={reconciliation}
          onChange={(e) => setReconciliation(e.target.value)}
          options={RECONCILIATION_FILTERS}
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
        <Card className="p-6 flex flex-col gap-4">
          {[1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className="h-14 w-full rounded-md" />
          ))}
        </Card>
      ) : !orders.length ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="No matching orders"
          description="Try adjusting your order search or status filters."
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeader>Order</TableHeader>
              <TableHeader>Customer</TableHeader>
              <TableHeader>Total</TableHeader>
              <TableHeader>Payment</TableHeader>
              <TableHeader>Fulfillment</TableHeader>
              <TableHeader>Date</TableHeader>
              <TableHeader className="text-right">Details</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {orders.map((order) => (
              <TableRow key={order.id}>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-caption font-semibold text-tide-secondary whitespace-nowrap">
                      {order.orderNumber}
                    </span>
                    {order.needsReconciliation && <ReconciliationBadge />}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="min-w-[150px]">
                    <p className="font-medium text-tide-text truncate">
                      {order.customer?.name || 'Customer'}
                    </p>
                    <p className="text-caption text-tide-muted truncate">
                      {order.customer?.email || '—'}
                    </p>
                  </div>
                </TableCell>
                <TableCell className="font-semibold text-tide-text tabular-nums whitespace-nowrap">
                  {formatPaiseToINR(order.totalAmountPaise)}
                </TableCell>
                <TableCell>
                  <PaymentStatusBadge status={order.paymentStatus} />
                </TableCell>
                <TableCell>
                  <OrderStatusBadge status={order.orderStatus} />
                </TableCell>
                <TableCell className="text-caption text-tide-muted whitespace-nowrap">
                  {new Date(order.createdAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Eye className="h-4 w-4" />}
                    onClick={() => setSelectedOrder(order)}
                  >
                    Manage
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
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

      {/* Order Detail & Safe Status Transition Modal */}
      <Modal
        open={Boolean(selectedOrder)}
        onClose={updatingStatus ? undefined : () => setSelectedOrder(null)}
        title={selectedOrder ? `Order ${selectedOrder.orderNumber}` : 'Order Details'}
        description="Status transitions are enforced server-side. Payment amounts and inventory cannot be altered here."
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setSelectedOrder(null)}>
            Close
          </Button>
        }
      >
        {selectedOrder && (
          <div className="flex flex-col gap-6">
            {selectedOrder.needsReconciliation && (
              <div className="p-4 rounded-lg bg-tide-danger-soft border border-tide-danger-border flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-tide-danger shrink-0 mt-0.5" />
                <div className="text-supporting">
                  <p className="font-semibold text-tide-text">Fulfillment Reconciliation Required</p>
                  <p className="text-caption text-tide-muted mt-0.5">
                    Issue code: <code className="font-mono">{selectedOrder.fulfillmentIssue}</code>.
                    This order cannot be advanced to confirmed/shipped/delivered until resolved.
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-tide-bg border border-tide-border">
                <p className="text-caption font-semibold uppercase tracking-wider text-tide-muted mb-2">
                  Payment Verification
                </p>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <PaymentStatusBadge status={selectedOrder.paymentStatus} />
                  {selectedOrder.payment?.signatureVerified && (
                    <span className="inline-flex items-center gap-1 text-caption font-medium text-tide-secondary">
                      <ShieldCheck className="h-3.5 w-3.5 text-tide-accent-hover" />
                      HMAC Verified
                    </span>
                  )}
                  {!selectedOrder.payment?.signatureVerified &&
                    selectedOrder.payment?.gatewayCaptureVerified && (
                      <span className="inline-flex items-center gap-1 text-caption font-medium text-tide-secondary">
                        <ShieldCheck className="h-3.5 w-3.5 text-tide-accent-hover" />
                        Gateway Capture Verified
                      </span>
                    )}
                </div>
                <p className="text-caption text-tide-muted">
                  Method: <span className="text-tide-text capitalize">{selectedOrder.payment?.method || '—'}</span>
                </p>
                <p className="text-caption text-tide-muted mt-0.5 break-all">
                  RZP Order: <span className="font-mono text-tide-text">{selectedOrder.payment?.razorpayOrderId || '—'}</span>
                </p>
                <p className="text-caption text-tide-muted mt-0.5 break-all">
                  RZP Payment: <span className="font-mono text-tide-text">{selectedOrder.payment?.razorpayPaymentId || '—'}</span>
                </p>
                <p className="text-caption text-tide-muted mt-0.5">
                  Inventory deducted: <strong className="text-tide-text">{selectedOrder.inventoryDeducted ? 'Yes' : 'No'}</strong>
                </p>
              </div>

              <div className="p-4 rounded-lg bg-tide-bg border border-tide-border">
                <p className="text-caption font-semibold uppercase tracking-wider text-tide-muted mb-2">
                  Shipping Address
                </p>
                <p className="text-supporting font-medium text-tide-text">
                  {selectedOrder.shippingAddress?.fullName}
                </p>
                <p className="text-caption text-tide-muted mt-0.5">
                  {selectedOrder.shippingAddress?.phone}
                </p>
                <p className="text-caption text-tide-text mt-1">
                  {selectedOrder.shippingAddress?.line1}
                  {selectedOrder.shippingAddress?.line2
                    ? `, ${selectedOrder.shippingAddress.line2}`
                    : ''}
                </p>
                <p className="text-caption text-tide-text">
                  {selectedOrder.shippingAddress?.city}, {selectedOrder.shippingAddress?.state} —{' '}
                  {selectedOrder.shippingAddress?.postalCode}
                </p>
              </div>
            </div>

            {/* Items Snapshot */}
            <div className="flex flex-col gap-3">
              <p className="text-caption font-semibold uppercase tracking-wider text-tide-muted">
                Purchased Items ({selectedOrder.items?.length || 0})
              </p>
              <div className="flex flex-col gap-2">
                {(selectedOrder.items || []).map((item, idx) => (
                  <div
                    key={`${item.product}-${idx}`}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg border border-tide-border"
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
              <div className="flex items-center justify-between pt-3 border-t border-tide-border">
                <span className="text-supporting font-semibold text-tide-text">Total Amount</span>
                <span className="font-display font-bold text-card text-tide-secondary tabular-nums">
                  {formatPaiseToINR(selectedOrder.totalAmountPaise)}
                </span>
              </div>
            </div>

            {/* Safe Status Transition Controls */}
            <div className="p-4 rounded-lg bg-tide-surface border border-tide-border flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-supporting font-semibold text-tide-text">
                  Fulfillment Status
                </span>
                <OrderStatusBadge status={selectedOrder.orderStatus} />
              </div>

              {selectedOrder.allowedNextStatuses?.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {selectedOrder.allowedNextStatuses.map((nextStatus) => (
                    <Button
                      key={nextStatus}
                      variant="primary"
                      size="sm"
                      loading={updatingStatus}
                      onClick={() => handleStatusUpdate(selectedOrder, nextStatus)}
                      className="capitalize"
                    >
                      Mark as {nextStatus}
                    </Button>
                  ))}
                </div>
              ) : (
                <p className="text-caption text-tide-muted">
                  No forward fulfillment transitions are currently permitted for this order state.
                </p>
              )}
              <p className="text-caption text-tide-muted">
                Manual cancellation is disabled until gateway cancellation and refund verification are integrated.
              </p>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
