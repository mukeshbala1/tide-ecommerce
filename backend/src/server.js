import { connectDatabase, disconnectDatabase } from './config/db.js';
import { validateEnv } from './config/env.js';
import { createApp } from './app.js';

let server;
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.info(`Received ${signal}. Starting graceful shutdown...`);

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      console.info('HTTP server closed');
    }
    await disconnectDatabase();
    console.info('Database disconnected. Exiting cleanly.');
    process.exit(0);
  } catch (err) {
    console.error('Error during graceful shutdown:', err?.message || 'Unknown error');
    process.exit(1);
  }
}

async function start() {
  try {
    const config = validateEnv();
    await connectDatabase(config.mongoUri);

    const app = createApp(config);
    server = app.listen(config.port, () => {
      console.info(
        `TIDE API listening on port ${config.port} (${config.nodeEnv})`
      );
    });

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('Startup failed:', err?.message || 'Unknown startup error');
    await disconnectDatabase().catch(() => {});
    process.exit(1);
  }
}

start();
