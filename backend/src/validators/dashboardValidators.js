import { z } from 'zod';
import { ORDER_STATUSES, PAYMENT_STATUSES } from '../models/Order.js';

export const USER_ROLES = Object.freeze(['user', 'sales', 'admin']);

export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  role: z.enum(USER_ROLES).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export const updateUserRoleSchema = z
  .object({
    role: z.enum(USER_ROLES, {
      error: 'Role must be one of user, sales, or admin',
    }),
  })
  .strict();

export const listAdminOrdersQuerySchema = z.object({
  q: z.string().trim().max(60).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  orderStatus: z.enum(ORDER_STATUSES).optional(),
  reconciliation: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export const listSalesOrdersQuerySchema = z.object({
  q: z.string().trim().max(60).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  orderStatus: z.enum(ORDER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

// Admin can only move fulfillment forward/cancelled — never back to pending.
export const updateOrderStatusSchema = z
  .object({
    orderStatus: z.enum(['confirmed', 'processing', 'shipped', 'delivered', 'cancelled'], {
      error: 'Order status must be confirmed, processing, shipped, delivered, or cancelled',
    }),
  })
  .strict();
