import AppError from '../utils/AppError.js';

const requests = new Map();

// Generic in-memory sliding-window limiter, keyed per authenticated user (or IP
// as a fallback). Each call site gets its own counter bucket via `bucket`.
const createRateLimit = ({ bucket, windowMs, max, message }) => (req, res, next) => {
  const key = `${bucket}:${req.user?._id?.toString() || req.ip}`;
  const now = Date.now();
  const record = requests.get(key) || { startedAt: now, count: 0 };
  if (now - record.startedAt > windowMs) { record.startedAt = now; record.count = 0; }
  record.count += 1;
  requests.set(key, record);
  if (record.count > max) return next(new AppError(message, 429));
  next();
};

export const aiRateLimit = createRateLimit({
  bucket: 'ai-ideas',
  windowMs: 15 * 60 * 1000,
  max: 8,
  message: 'Too many idea-generation requests. Please try again in 15 minutes.'
});

export const researchRateLimit = createRateLimit({
  bucket: 'research-papers',
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: 'Too many research paper searches. Please try again in 15 minutes.'
});

export const researchAnalyzeRateLimit = createRateLimit({
  bucket: 'research-papers-analyze',
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many analysis requests. Please try again in 15 minutes.'
});
