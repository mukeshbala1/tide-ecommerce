import { Router } from 'express';
import { createPaymentController } from '../controllers/paymentController.js';
import { createAuthenticate } from '../middleware/auth.js';
import { validateObjectId, validateRequest } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createRazorpayOrderSchema,
  recordPaymentFailureSchema,
  verifyRazorpayPaymentSchema,
} from '../validators/orderValidators.js';

export function createPaymentRouter(config, options = {}) {
  const router = Router();
  const controller = createPaymentController(config, options);
  const authenticate = createAuthenticate(config);

  router.use(authenticate);

  router.post(
    '/razorpay/order',
    validateRequest(createRazorpayOrderSchema),
    asyncHandler(controller.createRazorpayOrder)
  );

  router.post(
    '/razorpay/verify',
    validateRequest(verifyRazorpayPaymentSchema),
    asyncHandler(controller.verifyRazorpayPayment)
  );

  router.post(
    '/razorpay/failed',
    validateRequest(recordPaymentFailureSchema),
    asyncHandler(controller.recordPaymentFailure)
  );

  router.post(
    '/razorpay/reconcile/:orderId',
    validateObjectId('orderId'),
    asyncHandler(controller.reconcileRazorpayOrder)
  );

  return router;
}
