import { z } from 'zod';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_FILE_BYTES,
  MAX_IMAGES_PER_PRODUCT,
} from '../config/cloudinary.js';
import { PRODUCT_CATEGORIES } from '../models/index.js';

const imageMetadataSchema = z
  .object({
    url: z
      .string({ error: 'Image URL is required' })
      .trim()
      .url('Image URL must be a valid URL')
      .refine((value) => value.startsWith('https://'), {
        message: 'Image URL must use HTTPS',
      }),
    publicId: z
      .string({ error: 'Image publicId is required' })
      .trim()
      .min(3, 'Image publicId is required')
      .max(240, 'Image publicId is too long'),
    alt: z.string().trim().max(140, 'Alt text cannot exceed 140 characters').optional().default(''),
  })
  .strict();

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'Slug must be at least 2 characters')
  .max(160, 'Slug cannot exceed 160 characters')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be URL-safe lowercase alphanumeric with hyphens');

export const createProductSchema = z
  .object({
    name: z
      .string({ error: 'Product name is required' })
      .trim()
      .min(2, 'Product name must be at least 2 characters')
      .max(140, 'Product name cannot exceed 140 characters'),
    slug: slugSchema.optional(),
    description: z
      .string({ error: 'Product description is required' })
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(3000, 'Description cannot exceed 3000 characters'),
    category: z.enum(PRODUCT_CATEGORIES, {
      error: `Category must be one of: ${PRODUCT_CATEGORIES.join(', ')}`,
    }),
    pricePaise: z
      .number({ error: 'pricePaise must be an integer' })
      .int('pricePaise must be an integer')
      .min(0, 'Price cannot be negative')
      .max(100000000, 'Price exceeds maximum permitted amount'),
    stock: z
      .number({ error: 'stock must be an integer' })
      .int('Stock must be an integer')
      .min(0, 'Stock cannot be negative')
      .max(100000, 'Stock exceeds maximum permitted value'),
    images: z
      .array(imageMetadataSchema)
      .max(MAX_IMAGES_PER_PRODUCT, `Maximum ${MAX_IMAGES_PER_PRODUCT} images allowed`)
      .optional()
      .default([]),
    featured: z.boolean().optional(),
  })
  .strict();

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(140).optional(),
    slug: slugSchema.optional(),
    description: z.string().trim().min(10).max(3000).optional(),
    category: z.enum(PRODUCT_CATEGORIES).optional(),
    pricePaise: z.number().int().min(0).max(100000000).optional(),
    stock: z.number().int().min(0).max(100000).optional(),
    images: z
      .array(imageMetadataSchema)
      .max(MAX_IMAGES_PER_PRODUCT, `Maximum ${MAX_IMAGES_PER_PRODUCT} images allowed`)
      .optional(),
    featured: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

/**
 * Query parameter schema for GET /api/products.
 * NOTE: `minPrice` and `maxPrice` are accepted in RUPEES (e.g., 1500 = ₹1,500)
 * and converted server-side to integer paise (× 100) before querying MongoDB.
 */
export const listProductsQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    category: z.enum(PRODUCT_CATEGORIES).optional(),
    minPrice: z.coerce.number().finite().min(0).max(1000000).optional(),
    maxPrice: z.coerce.number().finite().min(0).max(1000000).optional(),
    featured: z.enum(['true', 'false']).optional(),
    inStock: z.enum(['true', 'false']).optional(),
    includeInactive: z.enum(['true', 'false']).optional(),
    sort: z
      .enum(['newest', 'price_asc', 'price_desc', 'name_asc', 'name_desc'])
      .optional()
      .default('newest'),
    page: z.coerce.number().int().min(1).max(1000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(12),
  })
  .refine(
    (q) =>
      q.minPrice === undefined ||
      q.maxPrice === undefined ||
      q.minPrice <= q.maxPrice,
    { message: 'minPrice cannot exceed maxPrice', path: ['minPrice'] }
  );

export const cloudinarySignatureSchema = z
  .object({
    fileName: z
      .string({ error: 'fileName is required' })
      .trim()
      .min(1, 'fileName is required')
      .max(180, 'fileName is too long'),
    mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES, {
      error: 'Only JPEG, PNG, and WebP images are permitted',
    }),
    fileSize: z
      .number({ error: 'fileSize is required in bytes' })
      .int('fileSize must be an integer byte count')
      .min(1, 'Image file cannot be empty')
      .max(MAX_IMAGE_FILE_BYTES, 'Image file cannot exceed 5 MB'),
  })
  .strict();
