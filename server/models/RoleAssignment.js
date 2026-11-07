import mongoose from 'mongoose';

const roleAssignmentSchema = new mongoose.Schema({
  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true,
    index: true
  },
  roleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProjectRole',
    required: true
  },
  memberId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  assignmentType: {
    type: String,
    enum: ['primary', 'secondary'],
    default: 'primary'
  },
  assignedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  assignmentStatus: {
    type: String,
    enum: ['active', 'removed'],
    default: 'active'
  },
  assignedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  versionKey: false
});

roleAssignmentSchema.index(
  { projectId: 1, roleId: 1, memberId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      assignmentStatus: 'active'
    }
  }
);

export default mongoose.model('RoleAssignment', roleAssignmentSchema);