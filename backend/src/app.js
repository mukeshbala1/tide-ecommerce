// Phase 1 baseline placeholder — Express server, MongoDB, Helmet, CORS, rate limiting,
// and API routes will be implemented in Phase 2.

export function createHealthResponse() {
  return {
    service: 'tide-ecommerce-api',
    status: 'phase-1-scaffold',
    timestamp: new Date().toISOString(),
  };
}
