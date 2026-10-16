import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
  description: { type: String, required: true, trim: true, minlength: 10, maxlength: 1000 },
  techStack: { type: [String], default: [] },
  status: { type: String, enum: ['Planning', 'In Progress', 'Completed'], default: 'Planning' }
}, { timestamps: true, versionKey: false });

export default mongoose.model('Project', projectSchema);
