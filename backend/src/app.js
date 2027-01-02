import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createCartRouter } from './routes/cartRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createOrderRouter } from './routes/orderRoutes.js';
import { createPaymentRouter } from './routes/paymentRoutes.js';
import { createProductRouter } from './routes/productRoutes.js';
import { createStatsRouter } from './routes/statsRoutes.js';
import { createUploadRouter } from './routes/uploadRoutes.js';
import { createUserRouter } from './routes/userRoutes.js';
import { createWishlistRouter } from './routes/wishlistRoutes.js';

/**
 * Creates a configured Express application without starting the HTTP listener.
 * This keeps unit/integration tests isolated and fast.
 */
export function createApp(config, options = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers
  app.use(helmet());

  // Restricted CORS
  app.use(
    cors({
      origin(origin, callback) {
        // Allow server-to-server, curl, and Supertest requests with no Origin header
        if (!origin) return callback(null, true);
        if (config.allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('CORS_ORIGIN_NOT_ALLOWED'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // Environment-specific request logging (disabled in test runner output)
  if (!config.isTest) {
    app.use(morgan(config.isProduction ? 'combined' : 'dev'));
  }

  // Request body size limits
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));

  // Public health & readiness routes
  app.use('/api/health', createHealthRouter());

  // Authentication, user-access, product catalog, commerce & upload routes
  app.use('/api/auth', createAuthRouter(config));
  app.use('/api/users', createUserRouter(config));
  app.use('/api/products', createProductRouter(config));
  app.use('/api/wishlist', createWishlistRouter(config));
  app.use('/api/cart', createCartRouter(config));
  app.use('/api/payments', createPaymentRouter(config, options));
  app.use('/api/orders', createOrderRouter(config));
  app.use('/api/stats', createStatsRouter(config));
  app.use('/api/uploads', createUploadRouter(config));

  // 404 and centralized error handling
  app.use(notFoundHandler);
  app.use(createErrorHandler(config));

  return app;
}
