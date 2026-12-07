import mongoose from 'mongoose';

const matchResultSchema = new mongoose.Schema({
  viewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  candidateId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  direction: { type: String, enum: ['individual-to-team', 'team-to-individual'], required: true },
  data: { type: mongoose.Schema.Types.Mixed, required: true },
  sourceUpdatedAt: { type: Date, required: true }
}, { timestamps: true, versionKey: false });

matchResultSchema.index({ viewerId: 1, candidateId: 1, projectId: 1, direction: 1 }, { unique: true });
export default mongoose.model('MatchResult', matchResultSchema);
