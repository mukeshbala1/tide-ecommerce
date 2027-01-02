import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5001),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters long'),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),
  CLIENT_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),
  // Cloudinary (optional at boot so non-upload tests/local dev can run before keys are added;
  // required at runtime whenever POST /api/uploads/cloudinary-signature is invoked)
  CLOUDINARY_CLOUD_NAME: z.string().trim().optional().default(''),
  CLOUDINARY_API_KEY: z.string().trim().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().trim().optional().default(''),
  CLOUDINARY_UPLOAD_FOLDER: z
    .string()
    .trim()
    .min(1)
    .default('tide-ecommerce/products'),
  // Razorpay Test Mode (optional at boot so non-payment tests run cleanly;
  // required at runtime on /api/payments/razorpay/* endpoints)
  RAZORPAY_KEY_ID: z.string().trim().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().trim().optional().default(''),
});

/**
 * Validates required backend environment variables without leaking secret values.
 * Throws a descriptive error listing missing/invalid variable names only.
 */
export function validateEnv(source = process.env) {
  const parsed = baseEnvSchema.safeParse(source);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration — ${details}`);
  }

  const allowedOrigins = parsed.data.CLIENT_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (parsed.data.NODE_ENV === 'production' && allowedOrigins.includes('*')) {
    throw new Error(
      'Invalid environment configuration — CLIENT_ORIGIN cannot contain wildcard "*" in production'
    );
  }

  return {
    nodeEnv: parsed.data.NODE_ENV,
    isProduction: parsed.data.NODE_ENV === 'production',
    isTest: parsed.data.NODE_ENV === 'test',
    port: parsed.data.PORT,
    mongoUri: parsed.data.MONGODB_URI,
    jwtSecret: parsed.data.JWT_SECRET,
    jwtExpiresIn: parsed.data.JWT_EXPIRES_IN,
    allowedOrigins,
    bcryptSaltRounds: parsed.data.BCRYPT_SALT_ROUNDS,
    cloudinary: {
      cloudName: parsed.data.CLOUDINARY_CLOUD_NAME,
      apiKey: parsed.data.CLOUDINARY_API_KEY,
      apiSecret: parsed.data.CLOUDINARY_API_SECRET,
      uploadFolder: parsed.data.CLOUDINARY_UPLOAD_FOLDER.replace(/^\/+|\/+$/g, ''),
    },
    razorpay: {
      keyId: parsed.data.RAZORPAY_KEY_ID,
      keySecret: parsed.data.RAZORPAY_KEY_SECRET,
    },
  };
}
