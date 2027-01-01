import { Router } from 'express';
import { getDatabaseStatus } from '../config/db.js';

export function createHealthRouter() {
  const router = Router();

  // Liveness endpoint
  router.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        service: 'tide-ecommerce-api',
        status: 'ok',
        timestamp: new Date().toISOString(),
      },
    });
  });

  // Readiness endpoint (checks active MongoDB connection)
  router.get('/ready', (_req, res) => {
    const db = getDatabaseStatus();
    const statusCode = db.ready ? 200 : 503;
    res.status(statusCode).json({
      success: db.ready,
      data: {
        service: 'tide-ecommerce-api',
        status: db.ready ? 'ready' : 'not_ready',
        database: db.state,
        timestamp: new Date().toISOString(),
      },
    });
  });

  return router;
}
