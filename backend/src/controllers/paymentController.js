import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  assertRazorpayTestModeConfig,
  getRazorpayClient,
  verifyRazorpaySignature,
} from '../config/razorpay.js';
import { Cart, Order, Product } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import {
  assertOrderTransition,
  assertPaymentTransition,
} from '../utils/orderTransitions.js';
import { sendSuccess } from '../utils/response.js';

const MIN_RAZORPAY_AMOUNT_PAISE = 100; // ₹1.00

function generateOrderNumber() {
  const year = new Date().getUTCFullYear();
  const token = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `TIDE-${year}-${token}`;
}

export function toOrderDto(doc) {
  const json = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  return {
    id: json.id || json._id?.toString(),
    orderNumber: json.orderNumber,
    checkoutAttemptId: json.checkoutAttemptId || null,
    checkoutCreationState: json.checkoutCreationState || 'ready',
    currency: json.currency,
    totalAmountPaise: json.totalAmountPaise,
    totalAmountRupees:
      json.totalAmountRupees || (json.totalAmountPaise / 100).toFixed(2),
    items: (json.items || []).map((item) => ({
      product: item.product?.toString(),
      owner: item.owner?.toString(),
      nameSnapshot: item.nameSnapshot,
      imageSnapshot: item.imageSnapshot || '',
      unitPricePaise: item.unitPricePaise,
      unitPriceRupees: (item.unitPricePaise / 100).toFixed(2),
      quantity: item.quantity,
      lineTotalPaise: item.lineTotalPaise,
      lineTotalRupees: (item.lineTotalPaise / 100).toFixed(2),
    })),
    shippingAddress: json.shippingAddress,
    payment: {
      provider: json.payment?.provider || 'razorpay',
      razorpayOrderId: json.payment?.razorpayOrderId || '',
      razorpayPaymentId: json.payment?.razorpayPaymentId || '',
      signatureVerified: Boolean(json.payment?.signatureVerified),
      gatewayCaptureVerified: Boolean(json.payment?.gatewayCaptureVerified),
      verificationSource: json.payment?.verificationSource || '',
      verifiedAt: json.payment?.verifiedAt || null,
      method: json.payment?.method || '',
      failureReason: json.payment?.failureReason || '',
    },
    paymentStatus: json.paymentStatus,
    orderStatus: json.orderStatus,
    inventoryDeducted: Boolean(json.inventoryDeducted),
    cartCleared: Boolean(json.cartCleared),
    fulfillmentIssue: json.fulfillmentIssue || '',
    createdAt: json.createdAt,
    updatedAt: json.updatedAt,
  };
}

/**
 * Inside an active MongoDB transaction session, deducts ONLY the purchased quantities
 * from the customer's cart, preserving unrelated products and additional quantities
 * added concurrently. MongoDB OCC retries the entire transaction on write conflict.
 */
async function clearPurchasedQuantitiesInSession(userId, purchasedItems, session) {
  const cart = await Cart.findOne({ user: userId }).session(session);
  if (!cart || cart.items.length === 0) return;

  const purchasedMap = new Map(
    purchasedItems.map((it) => [it.product.toString(), it.quantity])
  );

  const nextItems = [];
  for (const entry of cart.items) {
    const pid = entry.product.toString();
    const boughtQty = purchasedMap.get(pid) || 0;
    const remaining = entry.quantity - boughtQty;
    if (remaining > 0) {
      nextItems.push({ product: entry.product, quantity: remaining });
    }
  }

  cart.items = nextItems;
  await cart.save({ session });
}

/**
 * Transaction-safe, exactly-once finalization of a captured Razorpay payment.
 *
 * Strictly executes inside a MongoDB replica-set transaction (`session.withTransaction`):
 * 1. NEVER performs external Razorpay API calls inside the retryable transaction callback.
 * 2. NEVER silently falls back to unsafe non-transactional updates.
 * 3. Atomically coordinates conditional stock updates, cart quantity cleanup,
 *    `cartCleared`, `inventoryDeducted`, `paymentStatus`, and `orderStatus`.
 * 4. If stock falls short for ANY item, reverts all partial decrements inside the same
 *    transaction and atomically records `paymentStatus: 'paid'`, `orderStatus: 'pending'`,
 *    and `fulfillmentIssue: 'insufficient_stock_after_capture'` for manual review.
 */
async function finalizeCapturedOrderInTransaction({
  orderId,
  paymentInfo,
  signatureVerified,
  gatewayCaptureVerified = false,
  verificationSource = '',
  testHooks = null,
}) {
  const session = await mongoose.startSession();
  let outcome = null;

  try {
    await session.withTransaction(async () => {
      // Reset per-attempt outcome cleanly on any MongoDB transient retry
      outcome = null;

      const fresh = await Order.findById(orderId).session(session);
      if (!fresh) {
        throw new ApiError(404, 'Order record not found', 'ORDER_NOT_FOUND');
      }

      // Idempotent path inside the transaction — preserves fulfillmentIssue reporting!
      if (fresh.paymentStatus === 'paid') {
        if (
          fresh.payment?.razorpayPaymentId &&
          fresh.payment.razorpayPaymentId !== paymentInfo.id
        ) {
          throw new ApiError(
            409,
            'This order has already been paid with a different payment ID',
            'ORDER_ALREADY_PAID'
          );
        }
        outcome = {
          order: fresh,
          alreadyProcessed: true,
          fulfillmentIssue: fresh.fulfillmentIssue || '',
        };
        return;
      }

      // Validate explicit payment state transition (pending|failed -> paid)
      assertPaymentTransition(fresh.paymentStatus, 'paid');

      // Prevent binding one Razorpay payment ID to two different orders
      const duplicatePaymentOwner = await Order.findOne({
        _id: { $ne: fresh._id },
        'payment.razorpayPaymentId': paymentInfo.id,
      })
        .session(session)
        .lean();
      if (duplicatePaymentOwner) {
        throw new ApiError(
          409,
          'This Razorpay payment ID is already associated with another order',
          'DUPLICATE_PAYMENT_ID'
        );
      }

      // Conditional stock deduction in deterministic product-ID order to avoid deadlocks
      const sortedItems = [...fresh.items].sort((a, b) =>
        a.product.toString().localeCompare(b.product.toString())
      );

      const decremented = [];
      let stockShortfallItem = null;

      for (const item of sortedItems) {
        const updatedProduct = await Product.findOneAndUpdate(
          {
            _id: item.product,
            isActive: true,
            stock: { $gte: item.quantity },
          },
          { $inc: { stock: -item.quantity } },
          { session, returnDocument: 'after' }
        );

        if (!updatedProduct) {
          stockShortfallItem = item;
          break;
        }
        decremented.push({ productId: item.product, quantity: item.quantity });
      }

      if (stockShortfallItem) {
        // Undo partial decrements inside the same transaction so zero stock is lost
        for (const d of decremented) {
          await Product.updateOne(
            { _id: d.productId },
            { $inc: { stock: d.quantity } },
            { session }
          );
        }

        fresh.paymentStatus = 'paid';
        fresh.orderStatus = 'pending';
        fresh.inventoryDeducted = false;
        fresh.cartCleared = false;
        fresh.fulfillmentIssue = 'insufficient_stock_after_capture';
        fresh.payment.razorpayPaymentId = paymentInfo.id;
        fresh.payment.signatureVerified = Boolean(signatureVerified);
        fresh.payment.gatewayCaptureVerified = Boolean(gatewayCaptureVerified);
        fresh.payment.verificationSource = verificationSource || '';
        fresh.payment.verifiedAt = new Date();
        fresh.payment.capturedAmountPaise = paymentInfo.amount;
        fresh.payment.method = paymentInfo.method || '';
        fresh.payment.failureReason = '';
        await fresh.save({ session });

        outcome = {
          order: fresh,
          alreadyProcessed: false,
          fulfillmentIssue: 'insufficient_stock_after_capture',
        };
        return;
      }

      // Optional test-only fault injection hook to verify full atomic rollback
      if (testHooks?.afterStockDecrement) {
        await testHooks.afterStockDecrement({ orderId: fresh._id, session });
      }

      // Clear ONLY purchased quantities BEFORE marking cartCleared = true, atomically
      await clearPurchasedQuantitiesInSession(fresh.user, fresh.items, session);

      // Optional test-only fault injection hook simulating crash during cart cleanup
      if (testHooks?.afterCartCleanup) {
        await testHooks.afterCartCleanup({ orderId: fresh._id, session });
      }

      assertOrderTransition(fresh.orderStatus, 'confirmed', { fulfillmentIssue: '' });

      fresh.paymentStatus = 'paid';
      fresh.orderStatus = 'confirmed';
      fresh.inventoryDeducted = true;
      fresh.cartCleared = true;
      fresh.fulfillmentIssue = '';
      fresh.payment.razorpayPaymentId = paymentInfo.id;
      fresh.payment.signatureVerified = Boolean(signatureVerified);
      fresh.payment.gatewayCaptureVerified = Boolean(gatewayCaptureVerified);
      fresh.payment.verificationSource = verificationSource || '';
      fresh.payment.verifiedAt = new Date();
      fresh.payment.capturedAmountPaise = paymentInfo.amount;
      fresh.payment.method = paymentInfo.method || '';
      fresh.payment.failureReason = '';
      await fresh.save({ session });

      outcome = {
        order: fresh,
        alreadyProcessed: false,
        fulfillmentIssue: '',
      };
    });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err?.code === 11000) {
      throw new ApiError(
        409,
        'Duplicate Razorpay payment identifier rejected',
        'DUPLICATE_PAYMENT_ID'
      );
    }
    throw err;
  } finally {
    await session.endSession();
  }

  return outcome;
}

function isAmbiguousGatewayError(err) {
  const status = err?.statusCode || err?.error?.http_code;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return false;
  }
  return true;
}

function buildCheckoutPayload(orderDoc, config) {
  return {
    order: toOrderDto(orderDoc),
    checkout: {
      keyId: config.razorpay.keyId,
      razorpayOrderId: orderDoc.payment.razorpayOrderId,
      amountPaise: orderDoc.totalAmountPaise,
      currency: orderDoc.currency,
      orderNumber: orderDoc.orderNumber,
      checkoutAttemptId: orderDoc.checkoutAttemptId || null,
      mode: 'test',
    },
  };
}

function normalizeAddressForCompare(addr = {}) {
  return [
    addr.fullName,
    addr.phone,
    addr.line1,
    addr.line2,
    addr.city,
    addr.state,
    addr.postalCode,
  ]
    .map((v) => String(v || '').trim())
    .join('|');
}

function normalizeItemsForCompare(items = []) {
  return [...items]
    .map(
      (it) =>
        `${it.product.toString()}:${Number(it.quantity)}:${Number(it.unitPricePaise)}`
    )
    .sort()
    .join('|');
}

async function buildAuthoritativeCartSnapshot(userId) {
  const cart = await Cart.findOne({ user: userId }).lean();
  if (!cart || !Array.isArray(cart.items) || cart.items.length === 0) {
    throw new ApiError(400, 'Your cart is empty', 'EMPTY_CART');
  }

  const productIds = cart.items.map((item) => item.product);
  const products = await Product.find({ _id: { $in: productIds } }).lean();
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  const orderItems = [];
  let totalAmountPaise = 0;

  for (const entry of cart.items) {
    const pid = entry.product.toString();
    const product = productMap.get(pid);

    if (!product || !product.isActive) {
      throw new ApiError(
        409,
        'One or more products in your cart are no longer available',
        'PRODUCT_UNAVAILABLE'
      );
    }
    if (product.stock < entry.quantity) {
      throw new ApiError(
        409,
        `Insufficient stock for "${product.name}". Only ${product.stock} available.`,
        'INSUFFICIENT_STOCK'
      );
    }

    const lineTotalPaise = product.pricePaise * entry.quantity;
    totalAmountPaise += lineTotalPaise;

    orderItems.push({
      product: product._id,
      owner: product.owner,
      nameSnapshot: product.name,
      imageSnapshot: product.images?.[0]?.url || '',
      unitPricePaise: product.pricePaise,
      quantity: entry.quantity,
      lineTotalPaise,
    });
  }

  if (totalAmountPaise < MIN_RAZORPAY_AMOUNT_PAISE) {
    throw new ApiError(
      400,
      'Order total must be at least ₹1.00 for Razorpay checkout',
      'AMOUNT_TOO_LOW'
    );
  }

  return { orderItems, totalAmountPaise };
}

export function createPaymentController(
  config,
  { razorpayClient = null, testHooks = null } = {}
) {
  /**
   * POST /api/payments/razorpay/order
   * Durable, customer-scoped checkout attempt idempotency:
   * - Persists `checkoutCreationState: 'initializing'` BEFORE calling Razorpay.
   * - Reuses existing `'ready'` pending checkout on retry without spawning duplicate gateway orders.
   * - Rejects concurrent `'initializing'` duplicates cleanly (`409`).
   * - Marks unexpected timeouts as `'ambiguous'` rather than silently duplicating payable orders.
   */
  async function createRazorpayOrder(req, res) {
    if (!razorpayClient) {
      assertRazorpayTestModeConfig(config);
    }

    const { shippingAddress, checkoutAttemptId } = req.body;
    const userId = req.user._id;
    const attemptId =
      checkoutAttemptId || `chk_${crypto.randomBytes(12).toString('hex')}`;

    // Always compute live cart snapshot so reuse NEVER silently returns an outdated cart or address
    const { orderItems, totalAmountPaise } = await buildAuthoritativeCartSnapshot(userId);

    // Check existing checkout attempt belonging strictly to this user
    if (checkoutAttemptId) {
      const existing = await Order.findOne({
        user: userId,
        checkoutAttemptId,
      });

      if (existing) {
        if (existing.paymentStatus === 'paid') {
          throw new ApiError(
            409,
            'This checkout attempt has already been paid',
            'CHECKOUT_ALREADY_PAID'
          );
        }
        if (existing.checkoutCreationState === 'initializing') {
          throw new ApiError(
            409,
            'Checkout order creation is already in progress. Please wait.',
            'CHECKOUT_IN_PROGRESS'
          );
        }
        if (existing.checkoutCreationState === 'ambiguous') {
          throw new ApiError(
            409,
            'Previous checkout creation timed out ambiguously. Please check My Orders before starting a new attempt.',
            'CHECKOUT_OUTCOME_AMBIGUOUS'
          );
        }
        if (existing.checkoutCreationState === 'failed') {
          throw new ApiError(
            409,
            'Previous checkout attempt failed during gateway order creation. Start a new checkout attempt to retry.',
            'CHECKOUT_ATTEMPT_FAILED'
          );
        }

        // Verify live cart, prices, total, AND shipping address match identically before reuse
        const sameItems =
          normalizeItemsForCompare(existing.items) ===
          normalizeItemsForCompare(orderItems);
        const sameTotal = existing.totalAmountPaise === totalAmountPaise;
        const sameAddress =
          normalizeAddressForCompare(existing.shippingAddress) ===
          normalizeAddressForCompare(shippingAddress);

        if (!sameItems || !sameTotal || !sameAddress) {
          throw new ApiError(
            409,
            'Your cart, prices, or shipping address changed since this checkout attempt started. Please start a fresh checkout.',
            'CHECKOUT_SNAPSHOT_CHANGED'
          );
        }

        if (
          existing.checkoutCreationState === 'ready' &&
          existing.payment?.razorpayOrderId
        ) {
          return sendSuccess(
            res,
            200,
            { ...buildCheckoutPayload(existing, config), reused: true },
            'Existing pending checkout reused'
          );
        }
      }
    }

    const orderNumber = generateOrderNumber();

    // Persist durable checkout attempt BEFORE calling external Razorpay gateway
    let pendingOrder;
    try {
      pendingOrder = await Order.create({
        orderNumber,
        checkoutAttemptId: attemptId,
        checkoutCreationState: 'initializing',
        user: userId,
        items: orderItems,
        currency: 'INR',
        totalAmountPaise,
        shippingAddress,
        payment: {
          provider: 'razorpay',
          signatureVerified: false,
        },
        paymentStatus: 'pending',
        orderStatus: 'pending',
        inventoryDeducted: false,
        cartCleared: false,
      });
    } catch (err) {
      if (err?.code === 11000 && checkoutAttemptId) {
        const winner = await Order.findOne({ user: userId, checkoutAttemptId });
        if (winner?.checkoutCreationState === 'ready' && winner.payment?.razorpayOrderId) {
          const sameItems =
            normalizeItemsForCompare(winner.items) ===
            normalizeItemsForCompare(orderItems);
          const sameTotal = winner.totalAmountPaise === totalAmountPaise;
          const sameAddress =
            normalizeAddressForCompare(winner.shippingAddress) ===
            normalizeAddressForCompare(shippingAddress);
          if (!sameItems || !sameTotal || !sameAddress) {
            throw new ApiError(
              409,
              'Your cart, prices, or shipping address changed since this checkout attempt started. Please start a fresh checkout.',
              'CHECKOUT_SNAPSHOT_CHANGED'
            );
          }
          return sendSuccess(
            res,
            200,
            { ...buildCheckoutPayload(winner, config), reused: true },
            'Existing pending checkout reused'
          );
        }
        throw new ApiError(
          409,
          'Checkout order creation is already in progress for this attempt.',
          'CHECKOUT_IN_PROGRESS'
        );
      }
      throw err;
    }

    const rzp = getRazorpayClient(config, razorpayClient);

    let rzpOrder;
    try {
      rzpOrder = await rzp.orders.create({
        amount: totalAmountPaise,
        currency: 'INR',
        receipt: orderNumber,
        notes: {
          orderNumber,
          userId: userId.toString(),
          checkoutAttemptId: attemptId,
        },
      });
    } catch (err) {
      const ambiguous = isAmbiguousGatewayError(err);
      await Order.updateOne(
        { _id: pendingOrder._id, checkoutCreationState: 'initializing' },
        {
          $set: {
            checkoutCreationState: ambiguous ? 'ambiguous' : 'failed',
            'payment.failureReason':
              err?.error?.description ||
              (ambiguous
                ? 'Gateway order creation timed out ambiguously'
                : 'Gateway rejected order creation'),
          },
        }
      );

      throw new ApiError(
        ambiguous ? 504 : 502,
        ambiguous
          ? 'Payment gateway timed out. Please check My Orders before retrying checkout.'
          : err?.error?.description || 'Failed to create payment order with Razorpay',
        ambiguous ? 'RAZORPAY_ORDER_TIMEOUT' : 'RAZORPAY_ORDER_FAILED'
      );
    }

    if (
      !rzpOrder?.id ||
      rzpOrder.amount !== totalAmountPaise ||
      rzpOrder.currency !== 'INR'
    ) {
      await Order.updateOne(
        { _id: pendingOrder._id, checkoutCreationState: 'initializing' },
        {
          $set: {
            checkoutCreationState: 'ambiguous',
            'payment.failureReason': 'Unexpected Razorpay order payload',
          },
        }
      );
      throw new ApiError(
        502,
        'Razorpay returned an unexpected order payload',
        'RAZORPAY_ORDER_MISMATCH'
      );
    }

    pendingOrder.checkoutCreationState = 'ready';
    pendingOrder.payment.razorpayOrderId = rzpOrder.id;
    await pendingOrder.save();

    return sendSuccess(
      res,
      201,
      { ...buildCheckoutPayload(pendingOrder, config), reused: false },
      'Razorpay checkout order created'
    );
  }

  /**
   * POST /api/payments/razorpay/verify
   * External Razorpay verification runs strictly OUTSIDE the retryable MongoDB transaction.
   */
  async function verifyRazorpayPayment(req, res) {
    if (!razorpayClient) {
      assertRazorpayTestModeConfig(config);
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const order = await Order.findOne({ 'payment.razorpayOrderId': razorpay_order_id });

    if (!order) {
      throw new ApiError(404, 'Checkout order not found', 'ORDER_NOT_FOUND');
    }
    if (order.user.toString() !== req.user._id.toString()) {
      throw new ApiError(
        403,
        'You do not have permission to verify this payment',
        'FORBIDDEN_ORDER_OWNERSHIP'
      );
    }

    const signatureOk = verifyRazorpaySignature({
      razorpayOrderId: order.payment.razorpayOrderId,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      keySecret: config.razorpay.keySecret,
    });

    if (!signatureOk) {
      throw new ApiError(
        400,
        'Payment signature verification failed',
        'INVALID_PAYMENT_SIGNATURE'
      );
    }

    // Fast idempotent path — ALWAYS preserves fulfillmentIssue / needsReconciliation!
    if (
      order.paymentStatus === 'paid' &&
      order.payment.razorpayPaymentId === razorpay_payment_id &&
      order.payment.signatureVerified
    ) {
      const hasIssue = Boolean(order.fulfillmentIssue);
      return sendSuccess(
        res,
        200,
        {
          order: toOrderDto(order),
          alreadyProcessed: true,
          needsReconciliation: hasIssue,
        },
        hasIssue
          ? 'Payment already verified — manual fulfillment review still required.'
          : 'Payment already verified'
      );
    }

    // Authoritative external Razorpay fetch (strictly outside DB transaction)
    const rzp = getRazorpayClient(config, razorpayClient);
    let paymentInfo;
    try {
      paymentInfo = await rzp.payments.fetch(razorpay_payment_id);
    } catch {
      throw new ApiError(
        502,
        'Unable to confirm payment status with Razorpay. Please retry verification.',
        'RAZORPAY_FETCH_FAILED'
      );
    }

    if (!paymentInfo || paymentInfo.id !== razorpay_payment_id) {
      throw new ApiError(400, 'Invalid Razorpay payment record', 'PAYMENT_MISMATCH');
    }
    if (paymentInfo.order_id !== order.payment.razorpayOrderId) {
      throw new ApiError(
        400,
        'Payment does not belong to this checkout order',
        'PAYMENT_ORDER_MISMATCH'
      );
    }
    if (paymentInfo.amount !== order.totalAmountPaise) {
      throw new ApiError(
        400,
        'Payment amount does not match the order total',
        'PAYMENT_AMOUNT_MISMATCH'
      );
    }
    if (paymentInfo.currency !== order.currency) {
      throw new ApiError(
        400,
        'Payment currency does not match INR',
        'PAYMENT_CURRENCY_MISMATCH'
      );
    }

    if (paymentInfo.status === 'failed') {
      // Atomic conditional update — never overwrites an already-paid order
      await Order.updateOne(
        { _id: order._id, paymentStatus: { $in: ['pending', 'failed'] } },
        {
          $set: {
            paymentStatus: 'failed',
            'payment.failureReason':
              paymentInfo.error_description || 'Payment failed at gateway',
          },
        }
      );
      throw new ApiError(
        400,
        paymentInfo.error_description || 'Payment failed. Your cart has been preserved.',
        'PAYMENT_FAILED'
      );
    }

    if (paymentInfo.status !== 'captured') {
      throw new ApiError(
        409,
        `Payment is currently "${paymentInfo.status}". Order will be confirmed once captured.`,
        'PAYMENT_PENDING'
      );
    }

    const result = await finalizeCapturedOrderInTransaction({
      orderId: order._id,
      paymentInfo,
      signatureVerified: true,
      gatewayCaptureVerified: true,
      verificationSource: 'hmac_signature',
      testHooks,
    });

    const hasIssue = Boolean(result.fulfillmentIssue || result.order.fulfillmentIssue);
    return sendSuccess(
      res,
      200,
      {
        order: toOrderDto(result.order),
        alreadyProcessed: result.alreadyProcessed,
        needsReconciliation: hasIssue,
      },
      hasIssue
        ? 'Payment captured, but stock became unavailable. Preserved for reconciliation and refund review.'
        : result.alreadyProcessed
        ? 'Order already confirmed'
        : 'Payment verified and order confirmed'
    );
  }

  /**
   * POST /api/payments/razorpay/failed
   * Uses atomic conditional update so a delayed failure/cancel callback can NEVER
   * overwrite an already verified `paid` order. Never touches cart or stock.
   */
  async function recordPaymentFailure(req, res) {
    const { razorpay_order_id, reason, cancelled } = req.body;
    const existing = await Order.findOne({ 'payment.razorpayOrderId': razorpay_order_id });

    if (!existing) {
      throw new ApiError(404, 'Checkout order not found', 'ORDER_NOT_FOUND');
    }
    if (existing.user.toString() !== req.user._id.toString()) {
      throw new ApiError(403, 'Forbidden', 'FORBIDDEN_ORDER_OWNERSHIP');
    }

    const updated = await Order.findOneAndUpdate(
      {
        _id: existing._id,
        user: req.user._id,
        paymentStatus: { $in: ['pending', 'failed'] },
      },
      {
        $set: {
          paymentStatus: cancelled ? 'pending' : 'failed',
          'payment.failureReason': reason,
        },
      },
      { returnDocument: 'after' }
    );

    if (!updated) {
      // Order transitioned to paid/refunded concurrently — preserve it untouched!
      const current = await Order.findById(existing._id);
      return sendSuccess(
        res,
        200,
        {
          order: toOrderDto(current),
          ignoredStaleFailure: true,
          needsReconciliation: Boolean(current?.fulfillmentIssue),
        },
        'Order is already finalized; delayed failure callback ignored'
      );
    }

    return sendSuccess(
      res,
      200,
      { order: toOrderDto(updated), ignoredStaleFailure: false },
      cancelled
        ? 'Payment cancelled — cart preserved'
        : 'Payment failure recorded — cart preserved'
    );
  }

  /**
   * POST /api/payments/razorpay/reconcile/:orderId
   * Recovers a captured Razorpay payment whose client callback was interrupted.
   * External Razorpay call runs strictly outside the MongoDB transaction.
   */
  async function reconcileRazorpayOrder(req, res) {
    if (!razorpayClient) {
      assertRazorpayTestModeConfig(config);
    }

    const order = await Order.findById(req.params.orderId);
    if (!order) {
      throw new ApiError(404, 'Order not found', 'ORDER_NOT_FOUND');
    }
    if (order.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      throw new ApiError(403, 'Forbidden', 'FORBIDDEN_ORDER_OWNERSHIP');
    }

    // Preserve accurate fulfillmentIssue reporting on repeated reconciliation calls!
    if (order.paymentStatus === 'paid') {
      const hasIssue = Boolean(order.fulfillmentIssue);
      return sendSuccess(
        res,
        200,
        {
          order: toOrderDto(order),
          reconciled: false,
          alreadyProcessed: true,
          needsReconciliation: hasIssue,
        },
        hasIssue
          ? 'Payment verified, but manual fulfillment review is still required.'
          : 'Order payment is already verified'
      );
    }

    if (!order.payment?.razorpayOrderId) {
      return sendSuccess(
        res,
        200,
        { order: toOrderDto(order), reconciled: false },
        'No Razorpay order ID is bound to this checkout attempt yet'
      );
    }

    const rzp = getRazorpayClient(config, razorpayClient);
    let paymentsResponse;
    try {
      paymentsResponse = await rzp.orders.fetchPayments(order.payment.razorpayOrderId);
    } catch {
      throw new ApiError(
        502,
        'Unable to query Razorpay order payments for reconciliation',
        'RAZORPAY_RECONCILE_FAILED'
      );
    }

    const captured = (paymentsResponse?.items || []).find(
      (p) =>
        p.status === 'captured' &&
        p.order_id === order.payment.razorpayOrderId &&
        p.amount === order.totalAmountPaise &&
        p.currency === order.currency
    );

    if (!captured) {
      return sendSuccess(
        res,
        200,
        { order: toOrderDto(order), reconciled: false },
        'No captured payment found for this order yet'
      );
    }

    const result = await finalizeCapturedOrderInTransaction({
      orderId: order._id,
      paymentInfo: captured,
      signatureVerified: false, // Server-to-server authoritative Razorpay fetch
      gatewayCaptureVerified: true,
      verificationSource: 'razorpay_api_reconcile',
      testHooks,
    });

    const hasIssue = Boolean(result.fulfillmentIssue || result.order.fulfillmentIssue);
    return sendSuccess(
      res,
      200,
      {
        order: toOrderDto(result.order),
        reconciled: true,
        alreadyProcessed: result.alreadyProcessed,
        needsReconciliation: hasIssue,
      },
      hasIssue
        ? 'Captured payment recovered, but stock is unavailable — manual review required.'
        : 'Captured payment reconciled successfully'
    );
  }

  return {
    createRazorpayOrder,
    verifyRazorpayPayment,
    recordPaymentFailure,
    reconcileRazorpayOrder,
  };
}
