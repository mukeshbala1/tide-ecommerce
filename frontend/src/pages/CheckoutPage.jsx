import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Lock,
  Package,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Skeleton,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { orderService } from '../services/orderService';
import { loadRazorpayCheckoutScript } from '../services/razorpayLoader';
import { formatPaiseToINR } from '../services/productService';
import {
  buildCheckoutFingerprint,
  clearCheckoutAttemptId,
  resolveCheckoutAttemptId,
} from '../utils/checkoutAttempt';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function CheckoutPage() {
  useDocumentTitle('Secure Checkout');
  const navigate = useNavigate();
  const toast = useToast();
  const { user, token } = useAuth();
  const {
    items,
    totalQuantity,
    subtotalPaise,
    canCheckout,
    hasUnavailableItems,
    hasStockIssues,
    loading: cartLoading,
    refreshCart,
  } = useCart();

  const [address, setAddress] = useState({
    fullName: user?.name || '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    postalCode: '',
  });
  const [errors, setErrors] = useState({});
  const [statusMessage, setStatusMessage] = useState(null);
  const [stage, setStage] = useState('idle'); // idle | creating | paying | verifying

  // Synchronous submission lock preventing duplicate clicks within the same tick.
  // Attempt ID persists in sessionStorage scoped to user.id + cart/address fingerprint.
  const submitLockRef = useRef(false);

  const setField = (key, value) => {
    setAddress((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const validateAddress = () => {
    const next = {};
    if (address.fullName.trim().length < 2) {
      next.fullName = 'Full name must be at least 2 characters.';
    }
    if (!/^[6-9]\d{9}$/.test(address.phone.trim())) {
      next.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (address.line1.trim().length < 5) {
      next.line1 = 'Enter your street address (at least 5 characters).';
    }
    if (address.city.trim().length < 2) {
      next.city = 'City is required.';
    }
    if (address.state.trim().length < 2) {
      next.state = 'State is required.';
    }
    if (!/^\d{6}$/.test(address.postalCode.trim())) {
      next.postalCode = 'Enter a valid 6-digit PIN code.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handlePaySecurely = async (event) => {
    event.preventDefault();
    if (submitLockRef.current || !canCheckout) return;

    setStatusMessage(null);
    if (!validateAddress()) return;

    submitLockRef.current = true;
    setStage('creating');

    try {
      await loadRazorpayCheckoutScript();

      const cleanedAddress = {
        fullName: address.fullName.trim(),
        phone: address.phone.trim(),
        line1: address.line1.trim(),
        line2: address.line2.trim(),
        city: address.city.trim(),
        state: address.state.trim(),
        postalCode: address.postalCode.trim(),
      };

      const fingerprint = buildCheckoutFingerprint(items, cleanedAddress);
      const { attemptId } = resolveCheckoutAttemptId({
        userId: user?.id,
        fingerprint,
      });
      const orderRes = await orderService.createCheckoutOrder(
        cleanedAddress,
        attemptId,
        { token }
      );
      const { order, checkout } = orderRes;
      const publicKey = checkout.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;

      if (!publicKey || !publicKey.startsWith('rzp_test_')) {
        throw new Error('Razorpay Test Mode key is not configured properly.');
      }

      setStage('paying');

      const rzpOptions = {
        key: publicKey,
        amount: checkout.amountPaise,
        currency: checkout.currency,
        name: 'TIDE',
        description: `Order ${checkout.orderNumber} (Test Mode)`,
        order_id: checkout.razorpayOrderId,
        prefill: {
          name: cleanedAddress.fullName,
          email: user?.email || '',
          contact: cleanedAddress.phone,
        },
        notes: {
          orderNumber: checkout.orderNumber,
        },
        theme: {
          color: '#134E4A',
        },
        modal: {
          ondismiss: async () => {
            try {
              await orderService.recordFailure(
                {
                  razorpay_order_id: checkout.razorpayOrderId,
                  reason: 'Checkout cancelled by customer',
                  cancelled: true,
                },
                { token }
              );
            } catch {
              // Keep UI honest even if background log fails
            }
            setStatusMessage({
              variant: 'info',
              title: 'Payment cancelled',
              body: 'Your cart items are safely preserved. You can retry whenever ready.',
            });
            setStage('idle');
            submitLockRef.current = false;
          },
        },
        handler: async (response) => {
          setStage('verifying');
          setStatusMessage({
            variant: 'info',
            title: 'Verifying payment securely...',
            body: 'Confirming HMAC signature and captured status with the server.',
          });

          try {
            const verifyRes = await orderService.verifyPayment(
              {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              },
              { token }
            );

            // Sync live cart strictly from backend after verified order creation
            clearCheckoutAttemptId(user?.id);
            await refreshCart().catch(() => { });

            if (verifyRes.needsReconciliation) {
              toast.info(
                'Payment received — review needed',
                'Stock changed during checkout. View order details for reconciliation status.'
              );
            } else {
              toast.success('Order confirmed', `Order ${verifyRes.order.orderNumber} is placed.`);
            }

            navigate(`/orders/${verifyRes.order.id}?confirmed=true`, { replace: true });
          } catch (err) {
            setStatusMessage({
              variant: 'error',
              title: 'Payment verification needs attention',
              body:
                err?.message ||
                'If your test payment succeeded, open My Orders to reconcile it.',
              orderId: order.id,
            });
            setStage('idle');
            submitLockRef.current = false;
          }
        },
      };

      const razorpayInstance = new window.Razorpay(rzpOptions);
      razorpayInstance.on('payment.failed', async (failureEvent) => {
        const desc =
          failureEvent?.error?.description || 'Payment failed at Razorpay gateway.';
        try {
          await orderService.recordFailure(
            {
              razorpay_order_id: checkout.razorpayOrderId,
              reason: desc,
              cancelled: false,
            },
            { token }
          );
        } catch { }
        setStatusMessage({
          variant: 'error',
          title: 'Payment failed',
          body: `${desc} Your cart has not been cleared.`,
        });
        setStage('idle');
        submitLockRef.current = false;
      });

      razorpayInstance.open();
    } catch (err) {
      if (
        err?.code === 'CHECKOUT_SNAPSHOT_CHANGED' ||
        err?.code === 'CHECKOUT_ATTEMPT_FAILED' ||
        err?.code === 'CHECKOUT_ALREADY_PAID'
      ) {
        clearCheckoutAttemptId(user?.id);
        await refreshCart().catch(() => {});
      }
      setStatusMessage({
        variant: 'error',
        title: 'Unable to start checkout',
        body: err?.message || 'Please check your shipping details and try again.',
      });
      setStage('idle');
      submitLockRef.current = false;
    }
  };

  if (cartLoading) {
    return (
      <div className="tide-container py-12">
        <Skeleton className="h-10 w-64 mb-8" />
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8">
          <Skeleton className="h-96 w-full rounded-lg" />
          <Skeleton className="h-72 w-full rounded-lg" />
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="tide-container py-16">
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" aria-hidden="true" />}
          title="Your cart is empty"
          description="Add products to your cart before proceeding to checkout."
          action={
            <Link to="/products">
              <Button variant="primary">Browse Products</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const busy = stage !== 'idle';

  return (
    <div className="tide-container py-8 lg:py-12">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <Link
            to="/cart"
            className="inline-flex items-center gap-1.5 text-supporting font-medium text-tide-muted hover:text-tide-secondary transition-colors mb-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Cart
          </Link>
          <h1 className="font-display text-page text-tide-text">Secure Checkout</h1>
        </div>
        <Badge variant="accent" className="py-1.5 px-3">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Razorpay Test Mode — No real money charged
        </Badge>
      </div>

      {(hasUnavailableItems || hasStockIssues) && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-lg bg-tide-danger-soft border border-tide-danger-border flex items-start gap-3"
        >
          <AlertTriangle className="h-5 w-5 text-tide-danger shrink-0 mt-0.5" />
          <div className="text-supporting">
            <p className="font-semibold text-tide-danger">Cart needs review before payment</p>
            <p className="text-tide-text/80 mt-0.5">
              One or more items are unavailable or exceed current stock.{' '}
              <Link to="/cart" className="font-semibold underline text-tide-secondary">
                Return to Cart
              </Link>{' '}
              to update quantities.
            </p>
          </div>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`mb-6 p-4 rounded-lg border text-supporting ${statusMessage.variant === 'error'
            ? 'bg-tide-danger-soft border-tide-danger-border text-tide-danger'
            : 'bg-tide-accent-soft/70 border-tide-accent/40 text-tide-secondary'
            }`}
        >
          <p className="font-semibold">{statusMessage.title}</p>
          <p className="mt-1 opacity-90">{statusMessage.body}</p>
          {statusMessage.orderId && (
            <Link
              to={`/orders/${statusMessage.orderId}`}
              className="inline-block mt-2 font-semibold underline"
            >
              View pending order &amp; reconcile
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 items-start">
        {/* Shipping Form */}
        <Card className="p-6 sm:p-8">
          <h2 className="font-display text-section text-tide-text mb-6">
            Shipping Address
          </h2>
          <form onSubmit={handlePaySecurely} className="flex flex-col gap-5" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Full Name"
                autoComplete="name"
                placeholder="Mukesh Bala"
                value={address.fullName}
                onChange={(e) => setField('fullName', e.target.value)}
                error={errors.fullName}
                disabled={busy}
                required
              />
              <Input
                label="Mobile Number"
                type="tel"
                autoComplete="tel"
                placeholder="9876543210"
                value={address.phone}
                onChange={(e) => setField('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                error={errors.phone}
                disabled={busy}
                required
              />
            </div>

            <Input
              label="Address Line 1"
              autoComplete="address-line1"
              placeholder="House / Flat No., Building, Street"
              value={address.line1}
              onChange={(e) => setField('line1', e.target.value)}
              error={errors.line1}
              disabled={busy}
              required
            />

            <Input
              label="Address Line 2 (Optional)"
              autoComplete="address-line2"
              placeholder="Landmark, Area"
              value={address.line2}
              onChange={(e) => setField('line2', e.target.value)}
              disabled={busy}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="City"
                autoComplete="address-level2"
                placeholder="Jharkhand"
                value={address.city}
                onChange={(e) => setField('city', e.target.value)}
                error={errors.city}
                disabled={busy}
                required
              />
              <Input
                label="State"
                autoComplete="address-level1"
                placeholder="Baharagora"
                value={address.state}
                onChange={(e) => setField('state', e.target.value)}
                error={errors.state}
                disabled={busy}
                required
              />
              <Input
                label="PIN Code"
                autoComplete="postal-code"
                placeholder="832101"
                value={address.postalCode}
                onChange={(e) =>
                  setField('postalCode', e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                error={errors.postalCode}
                disabled={busy}
                required
              />
            </div>

            <div className="pt-4 border-t border-tide-border flex flex-col sm:flex-row gap-3">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="flex-1"
                loading={busy}
                disabled={!canCheckout}
                leftIcon={!busy ? <Lock className="h-4 w-4" /> : undefined}
              >
                {stage === 'creating'
                  ? 'Preparing Order...'
                  : stage === 'paying'
                    ? 'Awaiting Razorpay...'
                    : stage === 'verifying'
                      ? 'Verifying Payment...'
                      : `Pay Securely ${formatPaiseToINR(subtotalPaise)}`}
              </Button>
              <Link to="/products">
                <Button variant="outline" size="lg" disabled={busy} className="w-full sm:w-auto">
                  Continue Shopping
                </Button>
              </Link>
            </div>
          </form>
        </Card>

        {/* Authoritative Order Summary */}
        <Card className="p-6 lg:sticky lg:top-24 flex flex-col gap-5">
          <h2 className="font-display text-card text-tide-text">
            Order Summary ({totalQuantity} item{totalQuantity === 1 ? '' : 's'})
          </h2>

          <div className="flex flex-col gap-4 max-h-80 overflow-y-auto pr-1">
            {items.map((item) => {
              const p = item.product;
              const imgUrl = p?.images?.[0]?.url;
              return (
                <div key={item.productId} className="flex items-center gap-3">
                  <div className="h-14 w-14 rounded-md bg-tide-bg border border-tide-border overflow-hidden shrink-0">
                    {imgUrl ? (
                      <img src={imgUrl} alt={p?.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-tide-muted">
                        <Package className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-supporting font-medium text-tide-text truncate">
                      {p?.name || 'Unavailable product'}
                    </p>
                    <p className="text-caption text-tide-muted">
                      Qty {item.quantity} × {formatPaiseToINR(item.unitPricePaise)}
                    </p>
                  </div>
                  <span className="text-supporting font-semibold text-tide-secondary whitespace-nowrap">
                    {formatPaiseToINR(item.lineTotalPaise)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="border-t border-tide-border pt-4 flex flex-col gap-2 text-supporting">
            <div className="flex justify-between text-tide-muted">
              <span>Currency</span>
              <span className="font-medium text-tide-text">INR (₹)</span>
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-tide-border/70">
              <span className="font-display text-card text-tide-text">Payable Total</span>
              <span className="font-display text-card font-bold text-tide-secondary">
                {formatPaiseToINR(subtotalPaise)}
              </span>
            </div>
          </div>

          <p className="text-caption text-tide-muted">
            The backend recalculates this exact amount in integer paise when creating
            the Razorpay Test Mode order and verifies payment signature before confirming.
          </p>
        </Card>
      </div>
    </div>
  );
}
