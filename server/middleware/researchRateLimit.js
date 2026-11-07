// ---------------------------------------------------------------------------
// researchRateLimit.js
//
// Rate limiting for the Research Paper module only.
//
// This lives in its own file rather than being added to the existing
// rateLimitMiddleware.js so that merging this module does not modify shared
// middleware. The existing aiRateLimit is untouched.
//
// Limits matter more here than elsewhere because each request fans out into
// multiple outbound calls to free public academic APIs. Staying well within
// their courtesy limits keeps the shared IP from being throttled.
// ---------------------------------------------------------------------------

import AppError from '../utils/AppError.js';

const buckets = new Map();

// Periodically drop stale buckets so the map cannot grow without bound in a
// long-running process. unref() keeps this timer from holding the event loop
// open during shutdown.
const CLEANUP_INTERVAL_MS = 30 * 60 * 1000;
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, record] of buckets) {
    if (now - record.startedAt > CLEANUP_INTERVAL_MS) buckets.delete(key);
  }
}, CLEANUP_INTERVAL_MS);
if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();

const createLimiter = ({ bucket, windowMs, max, message }) => (req, res, next) => {
  // Key on the authenticated user when available so one noisy user cannot
  // exhaust the quota for everyone behind the same IP.
  const key = `${bucket}:${req.user?._id?.toString() || req.ip}`;
  const now = Date.now();
  const record = buckets.get(key) || { startedAt: now, count: 0 };

  if (now - record.startedAt > windowMs) {
    record.startedAt = now;
    record.count = 0;
  }
  record.count += 1;
  buckets.set(key, record);

  const remaining = Math.max(0, max - record.count);
  res.set('X-RateLimit-Limit', String(max));
  res.set('X-RateLimit-Remaining', String(remaining));

  if (record.count > max) {
    const retryAfterSeconds = Math.ceil((record.startedAt + windowMs - now) / 1000);
    res.set('Retry-After', String(retryAfterSeconds));
    return next(new AppError(message, 429));
  }
  return next();
};

/** Paper search: the expensive path, fans out to several providers per call. */
export const researchSearchRateLimit = createLimiter({
  bucket: 'research-search',
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: 'Too many paper searches. Please wait a few minutes before searching again.'
});

/** Analysis: cheaper, no outbound provider calls, so a higher ceiling. */
export const researchAnalyzeRateLimit = createLimiter({
  bucket: 'research-analyze',
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many analysis requests. Please wait a few minutes and try again.'
});

/** Saving/deleting: ordinary database writes. */
export const researchWriteRateLimit = createLimiter({
  bucket: 'research-write',
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: 'Too many save requests. Please wait a few minutes and try again.'
});
