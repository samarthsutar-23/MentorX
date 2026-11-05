import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
  phase: { type: mongoose.Schema.Types.ObjectId, required: true },
  milestone: { type: mongoose.Schema.Types.ObjectId, ref: 'Milestone', default: null },
  status: { type: String, enum: ['Todo', 'In Progress', 'Blocked', 'Completed'], default: 'Todo' },
  dueDate: { type: Date, default: null },
  assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  dependencies: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }]
}, { timestamps: true, versionKey: false });

taskSchema.index({ project: 1, phase: 1 });
taskSchema.index({ project: 1, dueDate: 1 });

export default mongoose.model('Task', taskSchema);
