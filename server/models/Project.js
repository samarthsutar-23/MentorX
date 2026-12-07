import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
  description: { type: String, required: true, trim: true, minlength: 10, maxlength: 1000 },
  techStack: { type: [String], default: [] },
  matching: {
    recruitmentStatus: { type: String, enum: ['open', 'paused', 'closed'], default: 'closed' },
    maxTeamSize: { type: Number, min: 1, max: 100, default: 5 },
    expectedCommitment: { type: String, trim: true, maxlength: 120, default: '' },
    domain: { type: String, trim: true, maxlength: 100, default: '' }
  },
  phases: [{
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    order: { type: Number, required: true, min: 0 },
    roadmapId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProjectRoadmap', default: null },
    roadmapPhaseId: { type: String, trim: true, maxlength: 40, default: null }
  }],
  status: { type: String, enum: ['Planning', 'In Progress', 'Completed'], default: 'Planning' }
}, { timestamps: true, versionKey: false });

export default mongoose.model('Project', projectSchema);
