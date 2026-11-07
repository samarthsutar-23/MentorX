import mongoose from 'mongoose';

// Score breakdown mirrors the seven scoring components. _id is disabled since
// this is a value object, matching the matchSchema convention in ProjectIdea.
const scoreBreakdownSchema = new mongoose.Schema({
  topic: { type: Number, min: 0, max: 100 },
  problem: { type: Number, min: 0, max: 100 },
  domain: { type: Number, min: 0, max: 100 },
  method: { type: Number, min: 0, max: 100 },
  keywords: { type: Number, min: 0, max: 100 },
  objective: { type: Number, min: 0, max: 100 },
  recency: { type: Number, min: 0, max: 100 }
}, { _id: false });

const researchPaperSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProjectIdea', default: null },

  // Primary provider identity, e.g. "openalex:W2741809807". Used for duplicate
  // detection when a paper has no DOI.
  externalId: { type: String, default: null, trim: true, maxlength: 255 },
  // Secondary provider identifiers must survive a save/reload cycle.
  externalIds: { type: Map, of: { type: String, maxlength: 255 }, default: {} },

  title: { type: String, required: true, trim: true, maxlength: 500 },
  authors: { type: [{ type: String, maxlength: 120 }], default: [], validate: [(items) => items.length <= 25, 'At most 25 authors can be stored.'] },
  publicationYear: { type: Number, default: null },
  journal: { type: String, default: '', trim: true, maxlength: 300 },
  conference: { type: String, default: '', trim: true, maxlength: 300 },
  abstract: { type: String, default: '', maxlength: 6000 },
  doi: { type: String, default: null, trim: true, maxlength: 255 },
  source: { type: String, default: '', trim: true, maxlength: 100 },
  paperUrl: { type: String, default: '', trim: true, maxlength: 2048 },
  pdfUrl: { type: String, default: '', trim: true, maxlength: 2048 },

  // null means the provider did not report a count, which is different from 0.
  citationCount: { type: Number, default: null },

  // Provider subject terms (concepts, fields of study, MeSH headings).
  keywords: { type: [{ type: String, maxlength: 80 }], default: [], validate: [(items) => items.length <= 8, 'At most 8 keywords can be stored.'] },

  researchType: {
    type: String,
    enum: ['journal', 'conference', 'preprint', 'review', 'survey', 'dataset', 'other'],
    default: 'other'
  },

  // Tri-state: true / false / null, where null means unknown. Declared as
  // Boolean with a null default so an unknown status is never stored as false.
  openAccess: { type: Boolean, default: null },

  relevanceScore: { type: Number, min: 0, max: 100, default: null },
  scoreBreakdown: { type: scoreBreakdownSchema, default: null },
  relevanceExplanation: { type: String, default: '', maxlength: 1500 },
  projectBenefits: { type: [{ type: String, maxlength: 200 }], default: [], validate: [(items) => items.length <= 3, 'At most 3 project benefits can be stored.'] }
}, { timestamps: true, versionKey: false });

// Supports the per-user duplicate lookups in the controller.
researchPaperSchema.index({ userId: 1, doi: 1 });
researchPaperSchema.index({ userId: 1, externalId: 1 });
researchPaperSchema.index({ userId: 1, projectId: 1 });

export default mongoose.model('ResearchPaper', researchPaperSchema);
