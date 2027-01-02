import crypto from 'node:crypto';
import {
  assertRazorpayTestModeConfig,
  getRazorpayClient,
  verifyRazorpaySignature,
} from '../config/razorpay.js';
import { Cart, Order, Product } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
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
 * Decrements ONLY the purchased quantities from the customer's cart, preserving
 * any unrelated products or additional quantities added during checkout.
 */
async function clearPurchasedQuantitiesFromCart(userId, purchasedItems) {
  const cart = await Cart.findOne({ user: userId });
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
  await cart.save();
}

/**
 * Finalizes a captured payment with:
 * - Atomic conditional stock deduction in deterministic product-ID order
 * - Full rollback compensation on any concurrent stock shortfall
 * - Exactly-once Order status flip (`inventoryDeducted: false -> true`)
 * - Preservation of captured payment record even if stock sold out mid-payment
 * - Targeted cart cleanup strictly after order finalization
 */
async function finalizeCapturedOrder({ order, paymentInfo, signatureVerified }) {
  // Fast idempotency check
  const fresh = await Order.findById(order._id);
  if (!fresh) {
    throw new ApiError(404, 'Order record not found', 'ORDER_NOT_FOUND');
  }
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
    return { order: fresh, alreadyProcessed: true };
  }

  // Ensure payment ID is not bound to another order
  const existingPaymentOwner = await Order.findOne({
    _id: { $ne: fresh._id },
    'payment.razorpayPaymentId': paymentInfo.id,
  }).lean();
  if (existingPaymentOwner) {
    throw new ApiError(
      409,
      'This Razorpay payment ID is already associated with another order',
      'DUPLICATE_PAYMENT_ID'
    );
  }

  // Deduct stock conditionally in deterministic sorted order to prevent deadlocks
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
      { returnDocument: 'after' }
    );

    if (!updatedProduct) {
      stockShortfallItem = item;
      break;
    }
    decremented.push({ productId: item.product, quantity: item.quantity });
  }

  const rollbackDecrements = async () => {
    for (const d of decremented) {
      await Product.updateOne({ _id: d.productId }, { $inc: { stock: d.quantity } });
    }
  };

  if (stockShortfallItem) {
    // Roll back partial deductions immediately so inventory stays strictly consistent.
    await rollbackDecrements();

    // Preserve the genuinely captured payment honestly for reconciliation/manual refund.
    const capturedRecord = await Order.findOneAndUpdate(
      {
        _id: fresh._id,
        paymentStatus: { $in: ['pending', 'failed'] },
        inventoryDeducted: false,
      },
      {
        $set: {
          paymentStatus: 'paid',
          orderStatus: 'pending',
          inventoryDeducted: false,
          fulfillmentIssue: 'insufficient_stock_after_capture',
          'payment.razorpayPaymentId': paymentInfo.id,
          'payment.signatureVerified': Boolean(signatureVerified),
          'payment.verifiedAt': new Date(),
          'payment.capturedAmountPaise': paymentInfo.amount,
          'payment.method': paymentInfo.method || '',
          'payment.failureReason': '',
        },
      },
      { returnDocument: 'after' }
    );

    if (!capturedRecord) {
      // Another concurrent verifier finalized first
      const winner = await Order.findById(fresh._id);
      return { order: winner, alreadyProcessed: true };
    }

    return {
      order: capturedRecord,
      alreadyProcessed: false,
      fulfillmentIssue: 'insufficient_stock_after_capture',
    };
  }

  // Atomically claim the order finalization strictly ONCE
  let finalizedOrder;
  try {
    finalizedOrder = await Order.findOneAndUpdate(
      {
        _id: fresh._id,
        paymentStatus: { $in: ['pending', 'failed'] },
        inventoryDeducted: false,
      },
      {
        $set: {
          paymentStatus: 'paid',
          orderStatus: 'confirmed',
          inventoryDeducted: true,
          fulfillmentIssue: '',
          'payment.razorpayPaymentId': paymentInfo.id,
          'payment.signatureVerified': Boolean(signatureVerified),
          'payment.verifiedAt': new Date(),
          'payment.capturedAmountPaise': paymentInfo.amount,
          'payment.method': paymentInfo.method || '',
          'payment.failureReason': '',
        },
      },
      { returnDocument: 'after' }
    );
  } catch (err) {
    // Roll back stock immediately on unique-key race (duplicate razorpayPaymentId)
    await rollbackDecrements();
    if (err?.code === 11000) {
      const winner = await Order.findById(fresh._id);
      if (winner?.payment?.razorpayPaymentId === paymentInfo.id) {
        return { order: winner, alreadyProcessed: true };
      }
      throw new ApiError(
        409,
        'Duplicate Razorpay payment identifier rejected',
        'DUPLICATE_PAYMENT_ID'
      );
    }
    throw err;
  }

  if (!finalizedOrder) {
    // Another concurrent verification won the atomic claim — undo our stock decrements!
    await rollbackDecrements();
    const winner = await Order.findById(fresh._id);
    if (
      winner?.payment?.razorpayPaymentId &&
      winner.payment.razorpayPaymentId !== paymentInfo.id
    ) {
      throw new ApiError(
        409,
        'Order was already paid with a different payment ID',
        'ORDER_ALREADY_PAID'
      );
    }
    return { order: winner, alreadyProcessed: true };
  }

  // Clear ONLY purchased quantities from the user's cart strictly once
  const claimedCartClear = await Order.findOneAndUpdate(
    { _id: finalizedOrder._id, cartCleared: false },
    { $set: { cartCleared: true } },
    { returnDocument: 'after' }
  );
  if (claimedCartClear) {
    await clearPurchasedQuantitiesFromCart(finalizedOrder.user, finalizedOrder.items);
    finalizedOrder = claimedCartClear;
  }

  return { order: finalizedOrder, alreadyProcessed: false };
}

export function createPaymentController(config, { razorpayClient = null } = {}) {
  /**
   * POST /api/payments/razorpay/order
   * Creates an authoritative pending Order snapshot & genuine Razorpay Test Mode order.
   */
  async function createRazorpayOrder(req, res) {
    if (!razorpayClient) {
      assertRazorpayTestModeConfig(config);
    }

    const { shippingAddress } = req.body;
    const userId = req.user._id;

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

    const orderNumber = generateOrderNumber();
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
        },
      });
    } catch (err) {
      const msg =
        err?.error?.description || 'Failed to create payment order with Razorpay';
      throw new ApiError(502, msg, 'RAZORPAY_ORDER_FAILED');
    }

    if (!rzpOrder?.id || rzpOrder.amount !== totalAmountPaise || rzpOrder.currency !== 'INR') {
      throw new ApiError(
        502,
        'Razorpay returned an unexpected order payload',
        'RAZORPAY_ORDER_MISMATCH'
      );
    }

    const pendingOrder = await Order.create({
      orderNumber,
      user: userId,
      items: orderItems,
      currency: 'INR',
      totalAmountPaise,
      shippingAddress,
      payment: {
        provider: 'razorpay',
        razorpayOrderId: rzpOrder.id,
        signatureVerified: false,
      },
      paymentStatus: 'pending',
      orderStatus: 'pending',
      inventoryDeducted: false,
      cartCleared: false,
    });

    return sendSuccess(
      res,
      201,
      {
        order: toOrderDto(pendingOrder),
        checkout: {
          keyId: config.razorpay.keyId,
          razorpayOrderId: rzpOrder.id,
          amountPaise: totalAmountPaise,
          currency: 'INR',
          orderNumber,
          mode: 'test',
        },
      },
      'Razorpay checkout order created'
    );
  }

  /**
   * POST /api/payments/razorpay/verify
   * Constant-time HMAC SHA-256 verification + authoritative Razorpay payment fetch
   * + atomic exactly-once inventory deduction + targeted cart cleanup.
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

    // Idempotent fast path if already verified with same payment ID
    if (
      order.paymentStatus === 'paid' &&
      order.payment.razorpayPaymentId === razorpay_payment_id &&
      order.payment.signatureVerified
    ) {
      return sendSuccess(
        res,
        200,
        { order: toOrderDto(order), alreadyProcessed: true },
        'Payment already verified'
      );
    }

    // Fetch authoritative payment state directly from Razorpay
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
      await Order.updateOne(
        { _id: order._id, paymentStatus: { $ne: 'paid' } },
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

    const result = await finalizeCapturedOrder({
      order,
      paymentInfo,
      signatureVerified: true,
    });

    if (result.fulfillmentIssue) {
      return sendSuccess(
        res,
        200,
        {
          order: toOrderDto(result.order),
          alreadyProcessed: result.alreadyProcessed,
          needsReconciliation: true,
        },
        'Payment captured, but stock became unavailable. Recorded for reconciliation and refund review.'
      );
    }

    return sendSuccess(
      res,
      200,
      {
        order: toOrderDto(result.order),
        alreadyProcessed: result.alreadyProcessed,
      },
      result.alreadyProcessed ? 'Order already confirmed' : 'Payment verified and order confirmed'
    );
  }

  /**
   * POST /api/payments/razorpay/failed
   * Records cancelled or failed payment attempts honestly without clearing cart or touching stock.
   */
  async function recordPaymentFailure(req, res) {
    const { razorpay_order_id, reason, cancelled } = req.body;
    const order = await Order.findOne({ 'payment.razorpayOrderId': razorpay_order_id });

    if (!order) {
      throw new ApiError(404, 'Checkout order not found', 'ORDER_NOT_FOUND');
    }
    if (order.user.toString() !== req.user._id.toString()) {
      throw new ApiError(403, 'Forbidden', 'FORBIDDEN_ORDER_OWNERSHIP');
    }
    if (order.paymentStatus === 'paid') {
      return sendSuccess(res, 200, { order: toOrderDto(order) }, 'Order is already paid');
    }

    order.paymentStatus = cancelled ? 'pending' : 'failed';
    order.payment.failureReason = reason;
    await order.save();

    return sendSuccess(
      res,
      200,
      { order: toOrderDto(order) },
      cancelled ? 'Payment cancelled — cart preserved' : 'Payment failure recorded — cart preserved'
    );
  }

  /**
   * POST /api/payments/razorpay/reconcile/:orderId
   * Recovers a captured Razorpay payment whose client verification callback was interrupted.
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
    if (order.paymentStatus === 'paid') {
      return sendSuccess(
        res,
        200,
        { order: toOrderDto(order), alreadyProcessed: true },
        'Order payment is already verified'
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

    const result = await finalizeCapturedOrder({
      order,
      paymentInfo: captured,
      signatureVerified: false, // Server-to-server authoritative Razorpay fetch
    });

    return sendSuccess(
      res,
      200,
      {
        order: toOrderDto(result.order),
        reconciled: true,
        alreadyProcessed: result.alreadyProcessed,
        needsReconciliation: Boolean(result.fulfillmentIssue),
      },
      'Captured payment reconciled successfully'
    );
  }

  return {
    createRazorpayOrder,
    verifyRazorpayPayment,
    recordPaymentFailure,
    reconcileRazorpayOrder,
  };
}
