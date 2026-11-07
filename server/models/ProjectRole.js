import mongoose from 'mongoose';

const requiredSkillSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80
  },
  requiredLevel: {
    type: String,
    enum: ['Beginner', 'Intermediate', 'Advanced', 'Expert'],
    default: 'Intermediate'
  }
}, { _id: false });

const projectRoleSchema = new mongoose.Schema({
  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true,
    index: true
  },
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  roleName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  description: {
    type: String,
    trim: true,
    maxlength: 700,
    default: ''
  },
  responsibilities: [{
    type: String,
    trim: true,
    maxlength: 250
  }],
  requiredSkills: {
    type: [requiredSkillSchema],
    default: []
  },
  preferredExperience: {
    type: String,
    enum: ['Beginner', 'Intermediate', 'Advanced', 'Expert'],
    default: 'Intermediate'
  },
  relevantPhases: [{
    type: String,
    trim: true,
    maxlength: 100
  }],
  associatedTasks: [{
    type: String,
    trim: true,
    maxlength: 160
  }],
  importance: {
    type: String,
    enum: ['Critical', 'High', 'Medium', 'Low'],
    default: 'Medium'
  },
  expectedContribution: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ''
  },
  status: {
    type: String,
    enum: ['active', 'archived'],
    default: 'active'
  }
}, {
  timestamps: true,
  versionKey: false
});

projectRoleSchema.index(
  { projectId: 1, roleName: 1 },
  { unique: true }
);

export default mongoose.model('ProjectRole', projectRoleSchema);