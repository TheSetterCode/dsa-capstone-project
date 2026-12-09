/** Small in-memory fixed-window rate limiter, keyed by a caller-supplied IP. */
export function createRateLimiter({ limit, windowMs, now = () => Date.now() } = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new TypeError('limit must be a positive whole number');
  if (!Number.isSafeInteger(windowMs) || windowMs < 1) throw new TypeError('windowMs must be a positive whole number');
  if (typeof now !== 'function') throw new TypeError('now must be a function');
  const attempts = new Map();
  let calls = 0;
  return Object.freeze({
    consume(key) {
      if (typeof key !== 'string' || !key) throw new TypeError('A rate-limit key is required');
      const currentTime = now();
      if (!Number.isFinite(currentTime)) throw new TypeError('Rate-limit clock must return a timestamp');
      let bucket = attempts.get(key);
      if (!bucket || currentTime - bucket.startedAt >= windowMs) {
        bucket = { startedAt: currentTime, count: 0 };
        attempts.set(key, bucket);
      }
      calls += 1;
      if (calls % 256 === 0) {
        for (const [ip, item] of attempts) if (currentTime - item.startedAt >= windowMs) attempts.delete(ip);
      }
      if (bucket.count >= limit) return false;
      bucket.count += 1;
      return true;
    },
  });
}
