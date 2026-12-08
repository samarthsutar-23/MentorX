import mongoose from 'mongoose';

const assessmentSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  module: { type: String, required: true, enum: ['coding', 'prediction', 'conceptual', 'adaptive-quiz'] },
  skill: { type: String, required: true, trim: true, maxlength: 80 },
  normalizedSkill: { type: String, required: true, trim: true, lowercase: true, maxlength: 80, index: true },
  cycleId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssessmentCycle', default: null, index: true },
  language: { type: String, enum: ['', 'C', 'C++', 'Java', 'Python', 'JavaScript'], default: '' },
  difficulty: { type: String, required: true, enum: ['Easy', 'Medium', 'Hard'] },
  questionType: { type: String, trim: true, maxlength: 80, default: '' },
  questionCount: { type: Number, required: true, min: 1, max: 20 },
  durationMinutes: { type: Number, required: true, min: 5, max: 180 },
  startedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, index: true },
  status: { type: String, enum: ['active', 'submitting', 'submitted', 'expired'], default: 'active', index: true },
  predictionStage: { type: String, enum: ['original', 'modified', 'complete'], default: 'original' },
  // Adaptive quizzes persist exactly one server-controlled current question.  The
  // short-lived lease makes answer/next requests safe across processes.
  adaptive: {
    currentQuestionIndex: { type: Number, default: 0, min: 0 },
    currentDifficulty: { type: String, enum: ['', 'Easy', 'Medium', 'Hard'], default: '' },
    state: { type: String, enum: ['', 'awaiting_answer', 'awaiting_next', 'generating', 'completed'], default: '' },
    operationKind: { type: String, enum: ['', 'answer', 'next'], default: '' },
    operationToken: { type: String, default: '' },
    leaseExpiresAt: { type: Date, default: null },
    topicsCovered: { type: [String], default: [] },
  },
  questions: { type: [mongoose.Schema.Types.Mixed], default: [] },
  answers: { type: [mongoose.Schema.Types.Mixed], default: [] },
  score: { type: Number, min: 0, max: 100, default: null },
  report: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true, versionKey: false });

assessmentSchema.index({ owner: 1, createdAt: -1 });
assessmentSchema.index({ owner: 1, normalizedSkill: 1, module: 1, status: 1, createdAt: -1 });
// A module attempt is immutable within its cycle. Retrying a module requires a new cycle.
assessmentSchema.index({ cycleId: 1, module: 1 }, { unique: true, sparse: true });

export default mongoose.model('Assessment', assessmentSchema);
