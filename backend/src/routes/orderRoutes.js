import { Router } from 'express';
import { getOrderById, listMyOrders } from '../controllers/orderController.js';
import { createAuthenticate } from '../middleware/auth.js';
import { validateObjectId, validateRequest } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { listMyOrdersQuerySchema } from '../validators/orderValidators.js';

export function createOrderRouter(config) {
  const router = Router();
  const authenticate = createAuthenticate(config);

  router.use(authenticate);

  // MUST stay before '/:id'
  router.get(
    '/mine',
    validateRequest(listMyOrdersQuerySchema, 'query'),
    asyncHandler(listMyOrders)
  );

  router.get('/:id', validateObjectId('id'), asyncHandler(getOrderById));

  return router;
}
