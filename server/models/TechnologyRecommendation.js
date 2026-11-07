import mongoose from 'mongoose';

const technologyRecommendationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  savedIdeaId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProjectIdea', default: null, index: true },
  inputData: { type: mongoose.Schema.Types.Mixed, required: true },
  recommendation: { type: mongoose.Schema.Types.Mixed, required: true },
  isSaved: { type: Boolean, default: false, index: true },
  expiresAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });

technologyRecommendationSchema.index({ userId: 1, createdAt: -1 });
technologyRecommendationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model('TechnologyRecommendation', technologyRecommendationSchema);
