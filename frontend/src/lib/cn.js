/**
 * Lightweight class name combiner for reusable UI primitives.
 */
export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}
