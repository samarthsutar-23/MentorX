import AppError from '../utils/AppError.js';

const requests = new Map();
export const aiRateLimit = (req, res, next) => {
  const key = req.user?._id?.toString() || req.ip;
  const now = Date.now(); const windowMs = 15 * 60 * 1000; const max = 8;
  const record = requests.get(key) || { startedAt: now, count: 0 };
  if (now - record.startedAt > windowMs) { record.startedAt = now; record.count = 0; }
  record.count += 1; requests.set(key, record);
  if (record.count > max) return next(new AppError('Too many idea-generation requests. Please try again in 15 minutes.', 429));
  next();
};
