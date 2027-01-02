import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdString = z
  .string({ error: 'productId is required' })
  .trim()
  .refine((val) => mongoose.isValidObjectId(val), {
    message: 'Invalid product identifier',
  });

export const addToCartSchema = z
  .object({
    productId: objectIdString,
    quantity: z
      .number({ error: 'quantity must be an integer' })
      .int('Quantity must be a whole number')
      .min(1, 'Quantity must be at least 1')
      .max(99, 'Quantity cannot exceed 99 per item')
      .default(1),
  })
  .strict();

export const updateCartItemSchema = z
  .object({
    quantity: z
      .number({ error: 'quantity must be an integer' })
      .int('Quantity must be a whole number')
      .min(1, 'Quantity must be at least 1')
      .max(99, 'Quantity cannot exceed 99 per item'),
  })
  .strict();
