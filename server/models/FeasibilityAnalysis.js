import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema({
  score: { type: Number, required: true, min: 0, max: 100 },
  analysis: { type: String, required: true, maxlength: 2000 },
  recommendations: { type: [String], default: [] }
}, { _id: false });

const riskSchema = new mongoose.Schema({
  risk: { type: String, required: true, maxlength: 500 },
  severity: { type: String, required: true, enum: ['Low', 'Medium', 'High', 'Critical'] },
  impact: { type: String, required: true, maxlength: 1000 },
  mitigation: { type: String, required: true, maxlength: 1000 }
}, { _id: false });

const feasibilityAnalysisSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  projectTitle: { type: String, required: true, trim: true, maxlength: 120 },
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
    reason: { type: String, required: true, maxlength: 1500 },
    mvpFeatures: { type: [String], default: [] },
    futureFeatures: { type: [String], default: [] }
  },
  finalRecommendation: {
    decision: { type: String, required: true, enum: ['Proceed', 'Proceed with Modifications', 'Reduce Project Scope', 'Not Recommended'] },
    reason: { type: String, required: true, maxlength: 2000 }
  },
  personalizedRecommendations: { type: [String], default: [] },
  inputSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true, versionKey: false });

export default mongoose.model('FeasibilityAnalysis', feasibilityAnalysisSchema);
