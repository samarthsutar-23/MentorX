import mongoose from 'mongoose';

// Roadmaps are embedded so a reviewed plan is versioned independently from live progress tasks.
const projectRoadmapSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  status: { type: String, enum: ['draft', 'approved', 'archived'], default: 'draft' },
  version: { type: Number, required: true, min: 1, default: 1 },
  inputSnapshot: { type: mongoose.Schema.Types.Mixed, required: true },
  roadmap: { type: mongoose.Schema.Types.Mixed, required: true }
}, { timestamps: true, versionKey: false });

projectRoadmapSchema.index({ userId: 1, projectId: 1, createdAt: -1 });
export default mongoose.model('ProjectRoadmap', projectRoadmapSchema);
