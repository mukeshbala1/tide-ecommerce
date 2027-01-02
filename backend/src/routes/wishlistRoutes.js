import { Router } from 'express';
import {
  addWishlistItem,
  getWishlist,
  removeWishlistItem,
} from '../controllers/wishlistController.js';
import { createAuthenticate } from '../middleware/auth.js';
import { validateObjectId } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createWishlistRouter(config) {
  const router = Router();
  const authenticate = createAuthenticate(config);

  router.use(authenticate);

  router.get('/', asyncHandler(getWishlist));
  router.post('/items/:productId', validateObjectId('productId'), asyncHandler(addWishlistItem));
  router.delete(
    '/items/:productId',
    validateObjectId('productId'),
    asyncHandler(removeWishlistItem)
  );

  return router;
}
