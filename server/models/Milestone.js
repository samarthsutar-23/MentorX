import mongoose from 'mongoose';

const milestoneSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  phase: { type: mongoose.Schema.Types.ObjectId, required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  dueDate: { type: Date, default: null },
  roadmapId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProjectRoadmap', default: null, index: true },
  roadmapMilestoneId: { type: String, trim: true, maxlength: 40, default: null }
}, { timestamps: true, versionKey: false });

milestoneSchema.index({ project: 1, phase: 1 });
milestoneSchema.index({ project: 1, roadmapId: 1, roadmapMilestoneId: 1 }, { unique: true, partialFilterExpression: { roadmapId: { $type: 'objectId' }, roadmapMilestoneId: { $type: 'string' } } });

export default mongoose.model('Milestone', milestoneSchema);
