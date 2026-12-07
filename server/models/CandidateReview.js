import mongoose from 'mongoose';

const candidateReviewSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  candidateId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  decision: { type: String, enum: ['APPROVED', 'REJECTED'], required: true },
  reason: { type: String, trim: true, maxlength: 1000, default: '' },
  reviewedAt: { type: Date, default: Date.now }
}, { timestamps: true, versionKey: false });

candidateReviewSchema.index({ projectId: 1, candidateId: 1 }, { unique: true });
export default mongoose.model('CandidateReview', candidateReviewSchema);
