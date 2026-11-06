import mongoose from 'mongoose';

const scheduledTaskSchema = new mongoose.Schema({
  taskId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task',
    required: true
  },
  scheduledStartDate: {
    type: Date,
    required: true
  },
  scheduledEndDate: {
    type: Date,
    required: true
  },
  plannedHours: {
    type: Number,
    min: 0,
    max: 168,
    default: 0
  },
  scheduleNotes: {
    type: String,
    maxlength: 500,
    default: ''
  }
}, { _id: true });

const weeklyPlanSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true,
    index: true
  },
  roadmapId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProjectRoadmap',
    required: true
  },
  roadmapVersion: {
    type: Number,
    required: true
  },
  weekStartDate: {
    type: Date,
    required: true
  },
  weekEndDate: {
    type: Date,
    required: true
  },
  weeklyObjective: {
    type: String,
    maxlength: 1000,
    default: ''
  },
  weeklyGoals: [{
    type: String,
    maxlength: 300
  }],
  deliverables: [{
    type: String,
    maxlength: 300
  }],
  scheduledTasks: [scheduledTaskSchema],
  status: {
    type: String,
    enum: ['DRAFT', 'APPROVED', 'COMPLETED', 'ARCHIVED'],
    default: 'DRAFT'
  },
  aiRecommendations: [{
    type: String,
    maxlength: 500
  }]
}, {
  timestamps: true,
  versionKey: false
});

weeklyPlanSchema.index(
  {
    userId: 1,
    projectId: 1,
    roadmapId: 1,
    weekStartDate: 1
  },
  { unique: true }
);

export default mongoose.model('WeeklyPlan', weeklyPlanSchema);