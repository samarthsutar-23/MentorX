import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'MatchRequest', required: true, index: true },
  type: { type: String, enum: ['INVITATION_RECEIVED', 'INVITATION_RESPONDED'], required: true },
  readAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

notificationSchema.index({ recipientId: 1, requestId: 1, type: 1 }, { unique: true });
export default mongoose.model('Notification', notificationSchema);
