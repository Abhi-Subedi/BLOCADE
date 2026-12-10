import type { NextRequest } from 'next/server';

export interface RateLimitOptions {
  /** Caller-provided key prefix, e.g. `auth:login:<email>`. */
  key: string;
  /** Maximum number of requests allowed within the window. */
  limit: number;
  /** Sliding window length in milliseconds. */
  windowMs: number;
}

export type RateLimitResult = { ok: true } | { ok: false; retryAfter: number };

// In-memory sliding window store. Suitable for a single instance; replace with
// a shared store (e.g. Redis/Upstash) when running multiple instances.
const buckets = new Map<string, number[]>();
const MAX_BUCKETS = 5000;
const MAX_RETENTION_MS = 60 * 60 * 1000;

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

function pruneBuckets(now: number): void {
  for (const [key, timestamps] of buckets) {
    const newest = timestamps[timestamps.length - 1] ?? 0;
    if (now - newest > MAX_RETENTION_MS) {
      buckets.delete(key);
    }
  }

  if (buckets.size > MAX_BUCKETS) {
    const excess = buckets.size - MAX_BUCKETS;
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

/**
 * Sliding-window rate limiter keyed by a caller-provided string plus the
 * client IP (from `x-forwarded-for` / `x-real-ip`). Returns `retryAfter` in
 * whole seconds when the limit is exceeded (SEC-007).
 */
export function enforceRateLimit(
  req: NextRequest,
  options: RateLimitOptions
): RateLimitResult {
  const now = Date.now();
  const bucketKey = `${options.key}:${getClientIp(req)}`;
  const windowStart = now - options.windowMs;

  const existing = buckets.get(bucketKey) ?? [];
  const recent = existing.filter((timestamp) => timestamp > windowStart);

  if (recent.length >= options.limit) {
    buckets.set(bucketKey, recent);
    const oldest = recent[0] ?? now;
    const retryAfterMs = oldest + options.windowMs - now;
    const retryAfter = Math.max(1, Math.ceil(retryAfterMs / 1000));
    return { ok: false, retryAfter };
  }

  recent.push(now);
  buckets.set(bucketKey, recent);
  pruneBuckets(now);
  return { ok: true };
}
