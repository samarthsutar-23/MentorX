import mongoose from 'mongoose';

const apiRateLimitSchema = new mongoose.Schema({
  subject: { type: String, required: true, maxlength: 100 },
  operation: { type: String, required: true, maxlength: 80 },
  windowStartedAt: { type: Date, required: true },
  count: { type: Number, required: true, min: 0, default: 0 },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });

apiRateLimitSchema.index({ subject: 1, operation: 1, windowStartedAt: 1 }, { unique: true });
// TTL removal bounds storage while retaining each completed window long enough
// for multi-instance enforcement throughout its lifetime.
apiRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('ApiRateLimit', apiRateLimitSchema);
