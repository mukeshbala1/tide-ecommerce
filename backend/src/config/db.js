import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let connectionListenersAttached = false;

function attachConnectionListeners(logger) {
  if (connectionListenersAttached) return;
  connectionListenersAttached = true;

  mongoose.connection.on('connected', () => {
    logger.info?.('MongoDB connection established');
  });

  mongoose.connection.on('error', () => {
    // Do not print raw error strings that could include connection URIs.
    logger.error?.('MongoDB connection error occurred');
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn?.('MongoDB connection disconnected');
  });
}

/**
 * Connects to MongoDB using Mongoose with explicit timeouts and graceful error handling.
 */
export async function connectDatabase(mongoUri, options = {}) {
  const logger = options.logger || console;

  if (!mongoUri || typeof mongoUri !== 'string') {
    throw new Error('MONGODB_URI is required to connect to MongoDB');
  }

  attachConnectionListeners(logger);

  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: options.serverSelectionTimeoutMS ?? 10000,
      autoIndex: options.autoIndex ?? process.env.NODE_ENV !== 'production',
    });
    return mongoose.connection;
  } catch (err) {
    const safeReason =
      err?.name === 'MongooseServerSelectionError'
        ? 'Could not reach MongoDB server within timeout'
        : err?.name || 'Database connection failed';
    throw new Error(`MongoDB connection failed (${safeReason})`);
  }
}

/**
 * Cleanly closes the active Mongoose connection.
 */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close(false);
  }
}

/**
 * Returns live database readiness state safe for public health endpoints.
 */
export function getDatabaseStatus() {
  const stateCode = mongoose.connection.readyState;
  const ready = stateCode === 1;
  return {
    ready,
    state: READY_STATE_LABELS[stateCode] || 'unknown',
  };
}
