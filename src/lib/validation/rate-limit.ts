/**
 * Token bucket per key, held in memory. Correct for one server process; on
 * serverless, each instance keeps its own count, so back it with a shared store
 * (see "Rate limits" in the README) before opening a deployment to the public.
 */
interface Bucket {
  tokens: number;
  at: number;
}

export function createRateLimiter({ limit, windowMs, maxKeys = 10_000 }: { limit: number; windowMs: number; maxKeys?: number }) {
  const buckets = new Map<string, Bucket>();
  return {
    /** Returns 0 when allowed, otherwise the seconds to wait. */
    take(key: string, now = Date.now()): number {
      const bucket = buckets.get(key) ?? { tokens: limit, at: now };
      const tokens = Math.min(limit, bucket.tokens + ((now - bucket.at) / windowMs) * limit);
      buckets.delete(key); // Re-inserting keeps the map ordered by last use.
      if (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value!);
      if (tokens < 1) {
        buckets.set(key, { tokens, at: now });
        return Math.ceil(((1 - tokens) / limit) * (windowMs / 1000));
      }
      buckets.set(key, { tokens: tokens - 1, at: now });
      return 0;
    },
  };
}
