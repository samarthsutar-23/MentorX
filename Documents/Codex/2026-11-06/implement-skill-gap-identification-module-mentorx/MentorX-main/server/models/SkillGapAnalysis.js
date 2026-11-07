import mongoose from 'mongoose';

const skillSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  category: { type: String, enum: ['Technical', 'Non-technical', 'Domain', 'Other'], default: 'Technical' },
  requiredLevel: { type: String, enum: ['Beginner', 'Intermediate', 'Advanced', 'Expert'], default: 'Intermediate' },
  importance: { type: String, enum: ['Low', 'Medium', 'High', 'Critical'], default: 'Medium' },
  reason: { type: String, trim: true, maxlength: 500, default: '' },
  relatedTask: { type: String, trim: true, maxlength: 180, default: '' },
  availableLevel: { type: String, enum: ['None', 'Beginner', 'Intermediate', 'Advanced', 'Expert'], default: 'None' },
  status: { type: String, enum: ['Available', 'Partially Available', 'Missing'], default: 'Missing' },
  severity: { type: String, enum: ['No Gap', 'Low', 'Medium', 'High', 'Critical'], default: 'High' },
  gapScore: { type: Number, min: 0, max: 100, default: 100 },
  evidenceConfidence: { type: Number, min: 0, max: 1, default: 0 },
  memberAvailability: { type: Number, min: 0, max: 100, default: 0 },
  members: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    name: { type: String, trim: true, maxlength: 100, default: '' },
    level: { type: String, enum: ['None', 'Beginner', 'Intermediate', 'Advanced', 'Expert'], default: 'None' },
    evidence: { type: String, trim: true, maxlength: 200, default: '' },
    verified: { type: Boolean, default: false },
  }],
}, { _id: false });

const skillGapAnalysisSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  // The current app has no team model. Null explicitly means a project-owner-only snapshot.
  teamId: { type: mongoose.Schema.Types.ObjectId, default: null },
  requiredSkills: { type: [skillSchema], default: [] },
  availableSkills: { type: [mongoose.Schema.Types.Mixed], default: [] },
  partialSkills: { type: [mongoose.Schema.Types.Mixed], default: [] },
  missingSkills: { type: [mongoose.Schema.Types.Mixed], default: [] },
  criticalGaps: { type: [mongoose.Schema.Types.Mixed], default: [] },
  skillGapScores: { type: [mongoose.Schema.Types.Mixed], default: [] },
  memberSkillMapping: { type: [mongoose.Schema.Types.Mixed], default: [] },
  recommendations: { type: mongoose.Schema.Types.Mixed, default: {} },
  overallSkillCoverage: { type: Number, min: 0, max: 100, default: 0 },
  readinessAssessment: { type: String, trim: true, maxlength: 1000, default: '' },
  scoringVersion: { type: Number, min: 0, default: 0 },
  analysisVersion: { type: Number, min: 1, default: 1 },
  inputSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true, versionKey: false });

skillGapAnalysisSchema.index({ userId: 1, projectId: 1, createdAt: -1 });
export default mongoose.model('SkillGapAnalysis', skillGapAnalysisSchema);
