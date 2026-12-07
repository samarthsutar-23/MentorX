import mongoose from 'mongoose';

const matchRequestSchema = new mongoose.Schema({
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  receiverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  requestType: { type: String, enum: ['join_request', 'invitation'], required: true },
  message: { type: String, trim: true, maxlength: 1000, default: '' },
  status: { type: String, enum: ['PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'], default: 'PENDING', index: true },
  respondedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

matchRequestSchema.index({ senderId: 1, receiverId: 1, projectId: 1, requestType: 1, status: 1 });
export default mongoose.model('MatchRequest', matchRequestSchema);
