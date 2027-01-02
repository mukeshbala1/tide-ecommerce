import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { orderService } from '../services/orderService';
import { formatPaiseToINR } from '../services/productService';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function OrderDetailPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { token } = useAuth();
  const { refreshCart } = useCart();
  const toast = useToast();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [reconciling, setReconciling] = useState(false);

  const justConfirmed = searchParams.get('confirmed') === 'true';
  useDocumentTitle(order?.orderNumber || 'Order Details');

  const fetchOrder = (signal) => {
    setLoading(true);
    setNotFound(false);
    setError('');
    orderService
      .getById(id, { token, signal })
      .then((data) => setOrder(data.order))
      .catch((err) => {
        if (err?.code === 'ABORTED') return;
        if (err?.status === 404 || err?.status === 400 || err?.status === 403) {
          setNotFound(true);
        } else {
          setError(err?.message || 'Unable to load order.');
        }
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchOrder(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token]);

  const handleReconcile = async () => {
    if (reconciling) return;
    setReconciling(true);
    try {
      const data = await orderService.reconcileOrder(order.id, { token });
      setOrder(data.order);
      if (data.reconciled) {
        await refreshCart().catch(() => {});
        toast.success('Payment reconciled', 'Your order status has been updated.');
      } else {
        toast.info('No capture found yet', 'Razorpay does not show a captured payment for this order.');
      }
    } catch (err) {
      toast.error('Reconciliation failed', err?.message || 'Please try again.');
    } finally {
      setReconciling(false);
    }
  };

  if (loading) {
    return (
      <div className="tide-container py-12">
        <Skeleton className="h-8 w-48 mb-6" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="tide-container py-16">
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="Order not found"
          description="This order does not exist or belongs to another account."
          action={
            <Link to="/orders">
              <Button variant="primary">Back to My Orders</Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="tide-container py-16">
        <ErrorState
          title="Could not load order"
          message={error || 'Unexpected error.'}
          onRetry={() => fetchOrder()}
        />
      </div>
    );
  }

  return (
    <div className="tide-container py-8 lg:py-12">
      <Link
        to="/orders"
        className="inline-flex items-center gap-1.5 text-supporting font-medium text-tide-muted hover:text-tide-secondary transition-colors mb-6"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to My Orders
      </Link>

      {/* Confirmation Banner */}
      {(justConfirmed || order.paymentStatus === 'paid') && !order.fulfillmentIssue && (
        <div className="mb-6 p-5 rounded-xl bg-tide-accent-soft border border-tide-accent/40 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="h-11 w-11 rounded-full bg-tide-secondary text-tide-accent inline-flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-card text-tide-secondary">
              Order Confirmed — Thank you for shopping with TIDE!
            </h2>
            <p className="text-supporting text-tide-text/80 mt-0.5">
              Payment verified server-side via Razorpay Test Mode HMAC signature &amp; capture check.
            </p>
          </div>
        </div>
      )}

      {order.fulfillmentIssue && (
        <div
          role="alert"
          className="mb-6 p-5 rounded-xl bg-tide-danger-soft border border-tide-danger-border flex items-start gap-3"
        >
          <AlertTriangle className="h-5 w-5 text-tide-danger shrink-0 mt-0.5" />
          <div className="text-supporting">
            <p className="font-semibold text-tide-danger">
              Payment captured — manual fulfillment review required
            </p>
            <p className="text-tide-text/80 mt-0.5">
              Stock ran out while your payment was being captured. Your payment record is
              preserved safely for review/refund ({order.fulfillmentIssue}).
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-caption font-semibold uppercase tracking-widest text-tide-accent-hover">
            Order Receipt
          </p>
          <h1 className="font-display text-page text-tide-text mt-1">{order.orderNumber}</h1>
          <p className="text-supporting text-tide-muted mt-1">
            Placed on{' '}
            {new Date(order.createdAt).toLocaleString('en-IN', {
              dateStyle: 'long',
              timeStyle: 'short',
            })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={order.paymentStatus === 'paid' ? 'teal' : order.paymentStatus === 'failed' ? 'danger' : 'neutral'} className="capitalize">
            Payment: {order.paymentStatus}
          </Badge>
          <Badge variant={order.orderStatus === 'confirmed' ? 'accent' : 'neutral'} className="capitalize">
            Order: {order.orderStatus}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8 items-start">
        {/* Purchased Items */}
        <Card className="p-6">
          <h2 className="font-display text-card text-tide-text mb-4">Purchased Items</h2>
          <div className="divide-y divide-tide-border">
            {order.items.map((item, idx) => (
              <div
                key={`${item.product}-${idx}`}
                className="py-4 first:pt-0 last:pb-0 flex items-center gap-4"
              >
                <div className="h-20 w-20 rounded-md bg-tide-bg border border-tide-border overflow-hidden shrink-0">
                  {item.imageSnapshot ? (
                    <img
                      src={item.imageSnapshot}
                      alt={item.nameSnapshot}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-tide-muted">
                      <Package className="h-6 w-6" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <Link
                    to={`/products/${item.product}`}
                    className="font-display font-semibold text-body text-tide-text hover:text-tide-secondary transition-colors block truncate"
                  >
                    {item.nameSnapshot}
                  </Link>
                  <p className="text-supporting text-tide-muted mt-0.5">
                    Qty {item.quantity} × {formatPaiseToINR(item.unitPricePaise)}
                  </p>
                </div>
                <span className="font-display font-bold text-body text-tide-secondary whitespace-nowrap">
                  {formatPaiseToINR(item.lineTotalPaise)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-6 pt-4 border-t border-tide-border flex items-center justify-between">
            <span className="font-display text-card text-tide-text">Total Paid</span>
            <span className="font-display text-section font-bold text-tide-secondary">
              {formatPaiseToINR(order.totalAmountPaise)}
            </span>
          </div>
        </Card>

        {/* Shipping & Payment Meta */}
        <div className="flex flex-col gap-6">
          <Card className="p-6">
            <h2 className="font-display text-card text-tide-text inline-flex items-center gap-2 mb-3">
              <MapPin className="h-4 w-4 text-tide-accent-hover" />
              Shipping Address
            </h2>
            <div className="text-supporting text-tide-muted flex flex-col gap-1">
              <p className="font-semibold text-tide-text">{order.shippingAddress?.fullName}</p>
              <p>{order.shippingAddress?.line1}</p>
              {order.shippingAddress?.line2 && <p>{order.shippingAddress.line2}</p>}
              <p>
                {order.shippingAddress?.city}, {order.shippingAddress?.state} —{' '}
                {order.shippingAddress?.postalCode}
              </p>
              <p className="pt-1">Phone: {order.shippingAddress?.phone}</p>
            </div>
          </Card>

          <Card className="p-6 flex flex-col gap-3">
            <h2 className="font-display text-card text-tide-text inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-tide-accent-hover" />
              Payment Details
            </h2>
            <div className="text-caption flex flex-col gap-2 text-tide-muted">
              <div className="flex justify-between gap-2">
                <span>Provider</span>
                <span className="font-medium text-tide-text">Razorpay (Test Mode)</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Order ID</span>
                <span className="font-mono text-tide-text truncate">
                  {order.payment?.razorpayOrderId || '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Payment ID</span>
                <span className="font-mono text-tide-text truncate">
                  {order.payment?.razorpayPaymentId || '—'}
                </span>
              </div>
              {order.payment?.failureReason && (
                <p className="text-tide-danger font-medium pt-1">
                  Note: {order.payment.failureReason}
                </p>
              )}
            </div>

            {order.paymentStatus !== 'paid' && (
              <Button
                variant="outline"
                size="sm"
                loading={reconciling}
                leftIcon={!reconciling ? <RefreshCw className="h-4 w-4" /> : undefined}
                onClick={handleReconcile}
                className="mt-2"
              >
                Reconcile Payment Status
              </Button>
            )}
          </Card>

          <Link to="/products">
            <Button variant="primary" className="w-full">
              Continue Shopping
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
