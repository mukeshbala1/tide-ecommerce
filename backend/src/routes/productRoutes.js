import { Router } from 'express';
import { createProductController } from '../controllers/productController.js';
import {
  authorizeRoles,
  createAuthenticate,
  requireProductOwnership,
} from '../middleware/auth.js';
import { validateObjectId, validateRequest } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
} from '../validators/productValidators.js';

export function createProductRouter(config) {
  const router = Router();
  const controller = createProductController(config);
  const authenticate = createAuthenticate(config);

  // Public catalog listing, search & filtering
  router.get(
    '/',
    validateRequest(listProductsQuerySchema, 'query'),
    asyncHandler(controller.listProducts)
  );

  // Seller/Admin management list (MUST be declared before '/:id')
  router.get(
    '/mine/list',
    authenticate,
    authorizeRoles('sales', 'admin'),
    validateRequest(listProductsQuerySchema, 'query'),
    asyncHandler(controller.listMyProducts)
  );

  // Public active product details
  router.get(
    '/:id',
    validateObjectId('id'),
    asyncHandler(controller.getProductById)
  );

  // Protected create (sales | admin)
  router.post(
    '/',
    authenticate,
    authorizeRoles('sales', 'admin'),
    validateRequest(createProductSchema),
    asyncHandler(controller.createProduct)
  );

  // Protected update (admin any | sales owned only)
  router.patch(
    '/:id',
    authenticate,
    validateObjectId('id'),
    requireProductOwnership('id'),
    validateRequest(updateProductSchema),
    asyncHandler(controller.updateProduct)
  );

  // Protected soft delete (admin any | sales owned only)
  router.delete(
    '/:id',
    authenticate,
    validateObjectId('id'),
    requireProductOwnership('id'),
    asyncHandler(controller.deleteProduct)
  );

  return router;
}
