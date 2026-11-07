import mongoose from 'mongoose';

const roleRecommendationSchema = new mongoose.Schema({
  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true,
    index: true
  },
  roleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProjectRole',
    required: true,
    index: true
  },
  memberId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  suitabilityScore: {
    type: Number,
    min: 0,
    max: 100,
    required: true
  },
  suitabilityLevel: {
    type: String,
    enum: ['Excellent Fit', 'Good Fit', 'Moderate Fit', 'Low Fit'],
    required: true
  },
  confidence: {
    type: String,
    enum: ['High', 'Medium', 'Low'],
    default: 'Low'
  },
  dataCoverage: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  matchingSkills: [{ type: String }],
  missingSkills: [{ type: String }],
  strengths: [{ type: String }],
  improvementSuggestions: [{ type: String }],
  explanation: {
    type: String,
    maxlength: 1000,
    default: ''
  },
  recommendationStatus: {
    type: String,
    enum: ['suggested', 'accepted', 'rejected'],
    default: 'suggested'
  }
}, {
  timestamps: true,
  versionKey: false
});

roleRecommendationSchema.index(
  { projectId: 1, roleId: 1, memberId: 1 },
  { unique: true }
);

export default mongoose.model(
  'RoleRecommendation',
  roleRecommendationSchema
);