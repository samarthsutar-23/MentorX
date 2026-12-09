import ApiRateLimit from '../models/ApiRateLimit.js';
import AppError from '../utils/AppError.js';

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const strictInteger = (value) => {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d*)$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
};
const parsePositive = (value, fallback, maximum) => {
  const parsed = strictInteger(value);
  return parsed !== null && parsed > 0 && parsed <= maximum ? parsed : fallback;
};
const parseGlobalLimit = (operation) => {
  const key = `ASSESSMENT_GLOBAL_RATE_LIMIT_${operation.toUpperCase()}`;
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === '') return 0;
  const parsed = strictInteger(raw);
  if (parsed === null || parsed > 1_000_000) throw new Error(`${key} must be an integer from 0 to 1000000.`);
  return parsed;
};
const operationConfig = (operation, defaultLimit) => ({
  operation,
  limit: parsePositive(process.env[`ASSESSMENT_RATE_LIMIT_${operation.toUpperCase()}`], defaultLimit, 1000),
  windowMs: parsePositive(process.env.ASSESSMENT_RATE_LIMIT_WINDOW_SECONDS, DEFAULT_WINDOW_MS / 1000, 24 * 60 * 60) * 1000,
  // Disabled by default; operators can enable a fleet-wide operation cap without trusting IPs.
  globalLimit: parseGlobalLimit(operation),
});

export const validateAssessmentRateLimitConfiguration = () => {
  const operations = [['generation', 4], ['execution', 20], ['prediction_reveal', 6], ['submission', 6], ['aggregation_retry', 10], ['quiz_progress', 50]];
  return operations.map(([operation, defaultLimit]) => operationConfig(operation, defaultLimit));
};

const consume = async ({ subject, operation, limit, windowMs, now = new Date() }) => {
  const windowStartedAt = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const expiresAt = new Date(windowStartedAt.getTime() + windowMs);
  const filter = { subject, operation, windowStartedAt, count: { $lt: limit } };
  const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt } };
  // A unique key plus conditional atomic update prevents concurrent requests and
  // separate Node instances from exceeding the same window allowance.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const record = await ApiRateLimit.findOneAndUpdate(filter, update, { new: true, upsert: true, setDefaultsOnInsert: true });
      if (record) return { allowed: true, remaining: Math.max(0, limit - record.count), retryAfterSeconds: Math.ceil((expiresAt.getTime() - now.getTime()) / 1000) };
    } catch (error) {
      if (error?.code !== 11000) throw error;
      // Another instance created this bucket; retry the conditional increment.
    }
  }
  return { allowed: false, remaining: 0, retryAfterSeconds: Math.ceil((expiresAt.getTime() - now.getTime()) / 1000) };
};

export const assessmentRateLimit = (operation, defaultLimit) => async (req, res, next) => {
  try {
    const config = operationConfig(operation, defaultLimit);
    const userResult = await consume({ subject: `user:${req.user._id}`, operation, limit: config.limit, windowMs: config.windowMs });
    if (!userResult.allowed) {
      res.set('Retry-After', String(userResult.retryAfterSeconds));
      res.set('X-RateLimit-Limit', String(config.limit));
      res.set('X-RateLimit-Remaining', '0');
      return next(new AppError('Too many assessment requests. Please wait before trying again.', 429));
    }
    if (config.globalLimit > 0) {
      const globalResult = await consume({ subject: 'global', operation, limit: config.globalLimit, windowMs: config.windowMs });
      if (!globalResult.allowed) {
        res.set('Retry-After', String(globalResult.retryAfterSeconds));
        res.set('X-RateLimit-Limit', String(config.globalLimit));
        res.set('X-RateLimit-Remaining', '0');
        res.set('X-RateLimit-Reset', String(Math.ceil(Date.now() / 1000) + globalResult.retryAfterSeconds));
        return next(new AppError('Assessment service is busy. Please try again shortly.', 429));
      }
    }
    res.set('X-RateLimit-Limit', String(config.limit));
    res.set('X-RateLimit-Remaining', String(userResult.remaining));
    res.set('X-RateLimit-Reset', String(Math.ceil(Date.now() / 1000) + userResult.retryAfterSeconds));
    return next();
  } catch (error) { return next(error); }
};

export const assessmentRateLimitInternals = { consume, operationConfig, strictInteger };
