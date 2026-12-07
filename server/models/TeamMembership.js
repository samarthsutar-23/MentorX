import mongoose from 'mongoose';

const teamMembershipSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, trim: true, maxlength: 100, default: 'Team member' },
  joinedAt: { type: Date, default: Date.now }
}, { timestamps: true, versionKey: false });

teamMembershipSchema.index({ projectId: 1, memberId: 1 }, { unique: true });
export default mongoose.model('TeamMembership', teamMembershipSchema);
