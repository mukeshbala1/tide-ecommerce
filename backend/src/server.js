import { createHealthResponse } from './app.js';

// Phase 1 baseline entry point — full Express HTTP listener is added in Phase 2.
console.log('TIDE API baseline initialized:', JSON.stringify(createHealthResponse()));
