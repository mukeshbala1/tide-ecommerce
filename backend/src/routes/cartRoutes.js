import { Router } from 'express';
import {
  addCartItem,
  clearCart,
  getCart,
  removeCartItem,
  updateCartItem,
} from '../controllers/cartController.js';
import { createAuthenticate } from '../middleware/auth.js';
import { validateObjectId, validateRequest } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  addToCartSchema,
  updateCartItemSchema,
} from '../validators/commerceValidators.js';

export function createCartRouter(config) {
  const router = Router();
  const authenticate = createAuthenticate(config);

  router.use(authenticate);

  router.get('/', asyncHandler(getCart));
  router.post('/items', validateRequest(addToCartSchema), asyncHandler(addCartItem));
  router.patch(
    '/items/:productId',
    validateObjectId('productId'),
    validateRequest(updateCartItemSchema),
    asyncHandler(updateCartItem)
  );
  router.delete(
    '/items/:productId',
    validateObjectId('productId'),
    asyncHandler(removeCartItem)
  );
  router.delete('/', asyncHandler(clearCart));

  return router;
}
