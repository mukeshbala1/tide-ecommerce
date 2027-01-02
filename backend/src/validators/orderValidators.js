import { z } from 'zod';

const shippingAddressSchema = z
  .object({
    fullName: z
      .string({ error: 'Full name is required' })
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters'),
    phone: z
      .string({ error: 'Phone number is required' })
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
    line1: z
      .string({ error: 'Address line 1 is required' })
      .trim()
      .min(5, 'Address must be at least 5 characters')
      .max(200, 'Address cannot exceed 200 characters'),
    line2: z.string().trim().max(200, 'Address line 2 is too long').optional().default(''),
    city: z
      .string({ error: 'City is required' })
      .trim()
      .min(2, 'City must be at least 2 characters')
      .max(80, 'City name is too long'),
    state: z
      .string({ error: 'State is required' })
      .trim()
      .min(2, 'State must be at least 2 characters')
      .max(80, 'State name is too long'),
    postalCode: z
      .string({ error: 'PIN code is required' })
      .trim()
      .regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
  })
  .strict();

// Strictly accepts shippingAddress + optional durable checkoutAttemptId — rejects
// client prices, totals, currency, items, or userId.
export const createRazorpayOrderSchema = z
  .object({
    shippingAddress: shippingAddressSchema,
    checkoutAttemptId: z
      .string()
      .trim()
      .min(8, 'checkoutAttemptId must be at least 8 characters')
      .max(80, 'checkoutAttemptId cannot exceed 80 characters')
      .regex(/^[A-Za-z0-9_-]+$/, 'checkoutAttemptId must be alphanumeric, hyphen, or underscore')
      .optional(),
  })
  .strict();

export const verifyRazorpayPaymentSchema = z
  .object({
    razorpay_order_id: z
      .string({ error: 'razorpay_order_id is required' })
      .trim()
      .min(6, 'Invalid Razorpay order ID')
      .max(80, 'Invalid Razorpay order ID'),
    razorpay_payment_id: z
      .string({ error: 'razorpay_payment_id is required' })
      .trim()
      .min(6, 'Invalid Razorpay payment ID')
      .max(80, 'Invalid Razorpay payment ID'),
    razorpay_signature: z
      .string({ error: 'razorpay_signature is required' })
      .trim()
      .min(16, 'Invalid payment signature')
      .max(200, 'Invalid payment signature'),
  })
  .strict();

export const recordPaymentFailureSchema = z
  .object({
    razorpay_order_id: z.string().trim().min(6).max(80),
    reason: z.string().trim().min(1).max(300).optional().default('Payment cancelled or failed'),
    cancelled: z.boolean().optional().default(false),
  })
  .strict();

export const listMyOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});
