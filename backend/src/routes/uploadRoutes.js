import { Router } from 'express';
import { createUploadController } from '../controllers/uploadController.js';
import { authorizeRoles, createAuthenticate } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cloudinarySignatureSchema } from '../validators/productValidators.js';

export function createUploadRouter(config) {
  const router = Router();
  const controller = createUploadController(config);
  const authenticate = createAuthenticate(config);

  router.post(
    '/cloudinary-signature',
    authenticate,
    authorizeRoles('sales', 'admin'),
    validateRequest(cloudinarySignatureSchema),
    asyncHandler(controller.signCloudinaryUpload)
  );

  return router;
}
