import mongoose from 'mongoose';

const researchPaperSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProjectIdea', default: null },
  title: { type: String, required: true, trim: true, maxlength: 500 },
  authors: { type: [String], default: [] },
  publicationYear: { type: Number, default: null },
  journal: { type: String, default: '' },
  conference: { type: String, default: '' },
  abstract: { type: String, default: '', maxlength: 4000 },
  doi: { type: String, default: '' },
  source: { type: String, default: '' },
  paperUrl: { type: String, default: '' },
  pdfUrl: { type: String, default: '' },
  citationCount: { type: Number, default: null },
  keywords: { type: [String], default: [] },
  relevanceScore: { type: Number, min: 0, max: 100, default: null },
  relevanceExplanation: { type: String, default: '' },
  projectBenefits: { type: [String], default: [] }
}, { timestamps: true, versionKey: false });

researchPaperSchema.index({ userId: 1, doi: 1 });

export default mongoose.model('ResearchPaper', researchPaperSchema);
