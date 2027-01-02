import { Order } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import {
  assertOrderTransition,
  isOrderPaymentVerified,
  ORDER_TRANSITIONS,
} from '../utils/orderTransitions.js';
import { sendSuccess } from '../utils/response.js';
import { escapeRegex } from '../utils/slug.js';
import { toOrderDto } from './paymentController.js';

/**
 * Formats an order strictly for a specific seller.
 * Exposes ONLY that seller's line items, subtotal, unit count, and broad shipping region.
 * Explicitly strips other sellers' items, cross-seller totals, and customer payment IDs/streets.
 */
export function toSellerOrderDto(doc, sellerIdStr) {
  const json = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const ownedItems = (json.items || [])
    .filter((item) => item.owner?.toString() === sellerIdStr)
    .map((item) => ({
      product: item.product?.toString(),
      nameSnapshot: item.nameSnapshot,
      imageSnapshot: item.imageSnapshot || '',
      unitPricePaise: item.unitPricePaise,
      unitPriceRupees: (item.unitPricePaise / 100).toFixed(2),
      quantity: item.quantity,
      lineTotalPaise: item.lineTotalPaise,
      lineTotalRupees: (item.lineTotalPaise / 100).toFixed(2),
    }));

  const sellerSubtotalPaise = ownedItems.reduce(
    (sum, item) => sum + item.lineTotalPaise,
    0
  );
  const sellerUnits = ownedItems.reduce((sum, item) => sum + item.quantity, 0);

  return {
    id: json.id || json._id?.toString(),
    orderNumber: json.orderNumber,
    currency: json.currency || 'INR',
    items: ownedItems,
    sellerUnits,
    sellerSubtotalPaise,
    sellerSubtotalRupees: (sellerSubtotalPaise / 100).toFixed(2),
    shippingRegion: {
      city: json.shippingAddress?.city || '',
      state: json.shippingAddress?.state || '',
      postalCode: json.shippingAddress?.postalCode || '',
    },
    paymentStatus: json.paymentStatus,
    paymentVerified: isOrderPaymentVerified(json),
    orderStatus: json.orderStatus,
    needsReconciliation:
      json.paymentStatus === 'paid' && Boolean(json.fulfillmentIssue),
    createdAt: json.createdAt,
    updatedAt: json.updatedAt,
  };
}

function toAdminOrderDto(doc) {
  const base = toOrderDto(doc);
  const customerDoc = doc.user && typeof doc.user === 'object' && doc.user._id
    ? {
        id: doc.user._id.toString(),
        name: doc.user.name,
        email: doc.user.email,
        role: doc.user.role,
      }
    : null;

  return {
    ...base,
    customer: customerDoc,
    needsReconciliation:
      base.paymentStatus === 'paid' && Boolean(base.fulfillmentIssue),
    allowedNextStatuses: getAllowedAdminNextStatuses(doc),
  };
}

/**
 * Computes valid forward fulfillment statuses an Admin may transition this order to.
 * Manual cancellation is intentionally disabled until gateway cancellation & refund
 * verification exist, preventing stranded captured payments or unsafe stock handling.
 */
function getAllowedAdminNextStatuses(order) {
  const raw = ORDER_TRANSITIONS[order.orderStatus] || [];
  const hasUnresolvedIssue = Boolean(order.fulfillmentIssue);
  const verifiedPaid =
    isOrderPaymentVerified(order) && Boolean(order.inventoryDeducted);

  return raw.filter((candidate) => {
    if (candidate === order.orderStatus) return false;
    if (candidate === 'cancelled') return false;
    if (hasUnresolvedIssue || !verifiedPaid) return false;
    return true;
  });
}

/**
 * GET /api/orders/mine — authenticated customer's own order history (paginated).
 */
export async function listMyOrders(req, res) {
  const { page = 1, limit = 10 } = req.query;
  const skip = (page - 1) * limit;

  const filter = { user: req.user._id };
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, {
    orders: orders.map(toOrderDto),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * GET /api/orders — Admin only. All customer orders with search, filters, pagination.
 */
export async function listAllOrders(req, res) {
  const {
    q,
    paymentStatus,
    orderStatus,
    reconciliation,
    page = 1,
    limit = 10,
  } = req.query;

  const filter = {};
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (orderStatus) filter.orderStatus = orderStatus;
  if (reconciliation === 'true') {
    filter.paymentStatus = 'paid';
    filter.fulfillmentIssue = { $ne: '' };
  } else if (reconciliation === 'false') {
    filter.fulfillmentIssue = '';
  }
  if (q) {
    filter.orderNumber = new RegExp(escapeRegex(q), 'i');
  }

  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('user', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Order.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, {
    orders: orders.map(toAdminOrderDto),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * GET /api/orders/sales — Sales Person (or Admin inspecting their own seller lines).
 * Strictly isolated: only returns authenticated seller's line items and subtotals.
 */
export async function listSalesOrders(req, res) {
  const { q, paymentStatus, orderStatus, page = 1, limit = 10 } = req.query;
  const sellerId = req.user._id;
  const sellerIdStr = sellerId.toString();

  const filter = { 'items.owner': sellerId };
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (orderStatus) filter.orderStatus = orderStatus;
  if (q) {
    filter.orderNumber = new RegExp(escapeRegex(q), 'i');
  }

  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Order.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, {
    orders: orders.map((order) => toSellerOrderDto(order, sellerIdStr)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * PATCH /api/orders/:id/status — Admin only.
 * Enforces state transition rules, prevents confirming unpaid or reconciliation-flagged orders,
 * and NEVER modifies payment amounts, payment status, or inventory counts.
 */
export async function updateOrderStatus(req, res) {
  const { orderStatus: nextStatus } = req.body;
  const order = await Order.findById(req.params.id).populate('user', 'name email role');

  if (!order) {
    throw new ApiError(404, 'Order not found', 'ORDER_NOT_FOUND');
  }

  if (order.orderStatus === nextStatus) {
    return sendSuccess(
      res,
      200,
      { order: toAdminOrderDto(order), unchanged: true },
      `Order is already ${nextStatus}`
    );
  }

  // Reject unsafe manual cancellation until verified gateway cancel/refund flow exists
  if (nextStatus === 'cancelled') {
    throw new ApiError(
      409,
      'Manual order cancellation is disabled until verified gateway cancellation and refund workflows are available',
      'MANUAL_CANCELLATION_DISABLED'
    );
  }

  // Enforce transition graph + unresolved fulfillmentIssue guard
  assertOrderTransition(order.orderStatus, nextStatus, {
    fulfillmentIssue: order.fulfillmentIssue,
  });

  // Never allow manual advancement of unpaid, unverified, or inventory-shortfall orders
  if (order.fulfillmentIssue) {
    throw new ApiError(
      409,
      'Order has an unresolved fulfillment issue and cannot advance until reconciliation is resolved',
      'UNRESOLVED_FULFILLMENT_ISSUE'
    );
  }
  if (!isOrderPaymentVerified(order) || !order.inventoryDeducted) {
    throw new ApiError(
      409,
      'Only authoritatively verified paid orders with confirmed inventory deduction can advance in fulfillment',
      'PAYMENT_VERIFICATION_REQUIRED'
    );
  }

  const updated = await Order.findOneAndUpdate(
    {
      _id: order._id,
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      fulfillmentIssue: order.fulfillmentIssue,
    },
    { $set: { orderStatus: nextStatus } },
    { returnDocument: 'after', runValidators: true }
  ).populate('user', 'name email role');

  if (!updated) {
    throw new ApiError(
      409,
      'Order status was modified concurrently. Please refresh and try again.',
      'ORDER_STATUS_CONFLICT'
    );
  }

  return sendSuccess(
    res,
    200,
    { order: toAdminOrderDto(updated), unchanged: false },
    `Order status updated to ${nextStatus}`
  );
}

/**
 * GET /api/orders/:id — authenticated owner or Admin only.
 */
export async function getOrderById(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new ApiError(404, 'Order not found', 'ORDER_NOT_FOUND');
  }

  if (
    order.user.toString() !== req.user._id.toString() &&
    req.user.role !== 'admin'
  ) {
    throw new ApiError(
      403,
      'You do not have permission to view this order',
      'FORBIDDEN_ORDER_OWNERSHIP'
    );
  }

  return sendSuccess(res, 200, {
    order: toOrderDto(order),
  });
}
