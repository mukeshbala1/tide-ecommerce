import { Router } from 'express';
import {
  getOrderById,
  listAllOrders,
  listMyOrders,
  listSalesOrders,
  updateOrderStatus,
} from '../controllers/orderController.js';
import { authorizeRoles, createAuthenticate } from '../middleware/auth.js';
import { validateObjectId, validateRequest } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  listAdminOrdersQuerySchema,
  listSalesOrdersQuerySchema,
  updateOrderStatusSchema,
} from '../validators/dashboardValidators.js';
import { listMyOrdersQuerySchema } from '../validators/orderValidators.js';

export function createOrderRouter(config) {
  const router = Router();
  const authenticate = createAuthenticate(config);

  router.use(authenticate);

  // Admin: all orders (with search, status filters, reconciliation filter, pagination)
  router.get(
    '/',
    authorizeRoles('admin'),
    validateRequest(listAdminOrdersQuerySchema, 'query'),
    asyncHandler(listAllOrders)
  );

  // MUST stay before '/:id'
  router.get(
    '/mine',
    validateRequest(listMyOrdersQuerySchema, 'query'),
    asyncHandler(listMyOrders)
  );

  // Sales Person (or Admin inspecting own seller lines) — MUST stay before '/:id'
  router.get(
    '/sales',
    authorizeRoles('sales', 'admin'),
    validateRequest(listSalesOrdersQuerySchema, 'query'),
    asyncHandler(listSalesOrders)
  );

  // Admin: guarded fulfillment status update
  router.patch(
    '/:id/status',
    authorizeRoles('admin'),
    validateObjectId('id'),
    validateRequest(updateOrderStatusSchema),
    asyncHandler(updateOrderStatus)
  );

  router.get('/:id', validateObjectId('id'), asyncHandler(getOrderById));

  return router;
}
