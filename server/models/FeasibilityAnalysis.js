import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema({
  score: { type: Number, required: true, min: 0, max: 100 },
  explanation: { type: String, required: true, maxlength: 2000 },
  recommendations: { type: [String], default: [] }
}, { _id: false });

const riskSchema = new mongoose.Schema({
  risk: { type: String, required: true, maxlength: 600 },
  severity: { type: String, required: true, enum: ['Low', 'Medium', 'High', 'Critical'] },
  impact: { type: String, required: true, maxlength: 1200 },
  mitigation: { type: String, required: true, maxlength: 1200 }
}, { _id: false });

const feasibilityAnalysisSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
  savedIdeaId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProjectIdea', default: null, index: true },
  projectSnapshot: {
    source: { type: String, required: true, enum: ['saved-project', 'saved-idea', 'manual'] },
    title: { type: String, required: true, maxlength: 160 },
    description: { type: String, required: true, maxlength: 2000 },
    techStack: { type: [String], default: [] },
    domain: { type: String, default: '', maxlength: 120 },
    projectType: { type: String, default: '', maxlength: 120 },
    objective: { type: String, default: '', maxlength: 1500 },
    requiredSkills: { type: [String], default: [] },
    keyFeatures: { type: [String], default: [] },
    constraints: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  overallFeasibility: {
    score: { type: Number, required: true, min: 0, max: 100 },
    classification: { type: String, required: true, enum: ['Highly Feasible', 'Feasible', 'Moderately Feasible', 'Difficult', 'Not Feasible'] },
    summary: { type: String, required: true, maxlength: 2000 }
  },
  technicalFeasibility: { type: categorySchema, required: true },
  skillFeasibility: { type: categorySchema, required: true },
  timeFeasibility: { type: categorySchema, required: true },
  financialFeasibility: { type: categorySchema, required: true },
  dataFeasibility: { type: categorySchema, required: true },
  resourceFeasibility: { type: categorySchema, required: true },
  teamFeasibility: { type: categorySchema, required: true },
  scalabilityFeasibility: { type: categorySchema, required: true },
  commercialFeasibility: { type: categorySchema, required: true },
  skillGaps: { type: [String], default: [] },
  majorRisks: { type: [riskSchema], default: [] },
  mvpRecommendation: {
    needed: { type: Boolean, required: true },
    reason: { type: String, required: true, maxlength: 1600 },
    mvpFeatures: { type: [String], default: [] },
    futureFeatures: { type: [String], default: [] }
  },
  finalRecommendation: {
    decision: { type: String, required: true, enum: ['Proceed', 'Proceed with Modifications', 'Reduce Project Scope', 'Not Recommended'] },
    reason: { type: String, required: true, maxlength: 2000 }
  },
  personalizedRecommendations: { type: [String], default: [] }
}, { timestamps: true, versionKey: false });

feasibilityAnalysisSchema.index({ userId: 1, createdAt: -1 });
export default mongoose.model('FeasibilityAnalysis', feasibilityAnalysisSchema);
