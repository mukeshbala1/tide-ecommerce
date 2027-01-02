import { Order } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/response.js';
import { toOrderDto } from './paymentController.js';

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
