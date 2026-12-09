import mongoose from 'mongoose';

const assessmentCycleSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  skill: { type: String, required: true, trim: true, maxlength: 80 },
  normalizedSkill: { type: String, required: true, trim: true, lowercase: true, maxlength: 80, index: true },
  status: { type: String, enum: ['collecting', 'finalized', 'abandoned'], default: 'collecting', index: true },
  finalizedAt: { type: Date, default: null },
  aggregation: {
    status: { type: String, enum: ['idle', 'pending', 'processing', 'completed', 'failed'], default: 'idle', index: true },
    attempts: { type: Number, default: 0, min: 0 },
    lastAttemptAt: { type: Date, default: null },
    leaseExpiresAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    nextRetryAt: { type: Date, default: null },
    lastError: { type: String, default: '', maxlength: 1000 },
  },
}, { timestamps: true, versionKey: false });

// One currently collecting cycle per owner and normalized skill. Finalized history remains unlimited.
assessmentCycleSchema.index({ owner: 1, normalizedSkill: 1 }, { unique: true, partialFilterExpression: { status: 'collecting' } });
assessmentCycleSchema.index({ owner: 1, normalizedSkill: 1, createdAt: -1 });

export default mongoose.model('AssessmentCycle', assessmentCycleSchema);
