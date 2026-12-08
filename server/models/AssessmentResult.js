import mongoose from 'mongoose';

const itemResultSchema = new mongoose.Schema({
  itemId: { type: String, required: true },
  earned: { type: Number, required: true, min: 0 },
  possible: { type: Number, required: true, min: 1 },
}, { _id: false });

const sectionResultSchema = new mongoose.Schema({
  moduleId: { type: String, required: true, enum: ['adaptive_quiz', 'coding', 'code_prediction', 'conceptual'] },
  name: { type: String, required: true },
  weight: { type: Number, required: true, min: 0, max: 100 },
  score: { type: Number, required: true, min: 0, max: 100 },
  earned: { type: Number, required: true, min: 0 },
  possible: { type: Number, required: true, min: 1 },
  weightedContribution: { type: Number, required: true, min: 0, max: 100 },
  itemResults: { type: [itemResultSchema], required: true },
}, { _id: false });

const assessmentResultSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  cycleId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  skillId: { type: String, required: true, trim: true, index: true },
  skillName: { type: String, required: true, trim: true },
  catalogVersion: { type: Number, required: true },
  sections: { type: [sectionResultSchema], required: true, validate: (items) => items.length === 4 },
  overallScore: { type: Number, required: true, min: 0, max: 100 },
  proficiency: { type: String, required: true, enum: ['Beginner', 'Intermediate', 'Advanced'] },
  idempotencyKey: { type: String, required: true, trim: true, maxlength: 120 },
  payloadHash: { type: String, required: true, select: false },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

assessmentResultSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
assessmentResultSchema.index({ userId: 1, skillId: 1, createdAt: -1 });

export default mongoose.model('AssessmentResult', assessmentResultSchema);
