import mongoose from 'mongoose';

const verifiedSkillScoreSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  skill: { type: String, required: true, trim: true, maxlength: 80 },
  normalizedSkill: { type: String, required: true, trim: true, lowercase: true, maxlength: 80, index: true },
  cycleId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssessmentCycle', required: true, unique: true, index: true },
  overallScore: { type: Number, required: true, min: 0, max: 100 },
  proficiency: { type: String, required: true, enum: ['Beginner', 'Intermediate', 'Advanced'] },
  confidence: { type: Number, required: true, min: 0, max: 100 },
  assessmentCoverage: { type: Number, required: true, min: 0, max: 100, default: 100 },
  confidenceMethodology: { type: String, required: true, default: 'evidence-quality-v1', maxlength: 80 },
  confidenceDetails: { type: mongoose.Schema.Types.Mixed, default: {} },
  assessmentIds: { type: [mongoose.Schema.Types.ObjectId], required: true, validate: { validator: ids => ids.length === 4 && new Set(ids.map(String)).size === 4, message: 'A score requires four unique assessment attempts.' } },
  componentScores: { type: mongoose.Schema.Types.Mixed, required: true },
  scoringVersion: { type: Number, required: true, default: 1 },
  calculatedAt: { type: Date, required: true, default: Date.now },
  cycleKey: { type: String, required: true, unique: true },
}, { timestamps: true, versionKey: false });
verifiedSkillScoreSchema.index({ owner: 1, normalizedSkill: 1, calculatedAt: -1 });
export default mongoose.model('VerifiedSkillScore', verifiedSkillScoreSchema);
