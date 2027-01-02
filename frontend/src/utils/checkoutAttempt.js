const KEY_PREFIX = 'tide_checkout_attempt_';

/**
 * Produces a deterministic fingerprint for the current cart snapshot & shipping address.
 * Changing any product, quantity, price, or address field invalidates the old attempt ID
 * so an outdated pending Razorpay order is never silently reused.
 */
export function buildCheckoutFingerprint(items = [], address = {}) {
  const normalizedItems = [...items]
    .map(
      (it) =>
        `${String(it.productId || it.product || '')}:${Number(it.quantity || 0)}:${Number(
          it.unitPricePaise || 0
        )}`
    )
    .sort()
    .join('|');

  const normalizedAddress = [
    address.fullName,
    address.phone,
    address.line1,
    address.line2,
    address.city,
    address.state,
    address.postalCode,
  ]
    .map((v) => String(v || '').trim())
    .join('|');

  return `${normalizedItems}::${normalizedAddress}`;
}

function getStorageKey(userId) {
  return `${KEY_PREFIX}${String(userId || 'anon')}`;
}

function defaultIdGenerator() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Retrieves the persisted attempt ID for the same user & exact checkout fingerprint,
 * or creates and persists a fresh one if missing or if cart/address changed.
 */
export function resolveCheckoutAttemptId({
  userId,
  fingerprint,
  storage = typeof window !== 'undefined' ? window.sessionStorage : null,
  generateId = defaultIdGenerator,
}) {
  const key = getStorageKey(userId);
  if (storage) {
    try {
      const raw = storage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.attemptId && parsed?.fingerprint === fingerprint) {
          return { attemptId: parsed.attemptId, reused: true };
        }
      }
    } catch {
      // Ignore corrupt sessionStorage entry and regenerate safely
    }
  }

  const attemptId = generateId();
  if (storage) {
    try {
      storage.setItem(
        key,
        JSON.stringify({ attemptId, fingerprint, createdAt: Date.now() })
      );
    } catch {
      // Ignore storage quota/privacy restrictions
    }
  }
  return { attemptId, reused: false };
}

export function clearCheckoutAttemptId(
  userId,
  storage = typeof window !== 'undefined' ? window.sessionStorage : null
) {
  if (!storage || !userId) return;
  try {
    storage.removeItem(getStorageKey(userId));
  } catch {
    // Ignore storage removal errors
  }
}
