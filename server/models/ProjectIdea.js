import mongoose from 'mongoose';

const matchSchema = new mongoose.Schema({
  overallScore: { type: Number, min: 0, max: 100 }, objectiveAlignment: { type: Number, min: 0, max: 100 }, skillFit: { type: Number, min: 0, max: 100 }, technologyFit: { type: Number, min: 0, max: 100 }, timeFit: { type: Number, min: 0, max: 100 }, budgetFit: { type: Number, min: 0, max: 100 }, teamFit: { type: Number, min: 0, max: 100 }, difficultyFit: { type: Number, min: 0, max: 100 }, skillMatch: { type: Number, min: 0, max: 100 }, technologyMatch: { type: Number, min: 0, max: 100 }, domainMatch: { type: Number, min: 0, max: 100 }, timeCompatibility: { type: Number, min: 0, max: 100 }, budgetCompatibility: { type: Number, min: 0, max: 100 }, teamCompatibility: { type: Number, min: 0, max: 100 }
}, { _id: false });

const projectIdeaSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, maxlength: 160 }, description: { type: String, required: true, maxlength: 1200 }, problem: { type: String, required: true, maxlength: 1200 }, solution: { type: String, required: true, maxlength: 1200 }, targetUsers: [String], domain: String, technologyStack: [String], requiredSkills: [String], difficulty: String, estimatedDuration: String, estimatedBudget: String, recommendedTeamSize: String, keyFeatures: [String], innovation: String, industryRelevance: String, commercialPotential: String, scalability: String, expectedOutcome: String, personalizedMatch: matchSchema, whyThisMatchesYou: [String], potentialChallenges: [String], recommendedImprovements: [String], feasibility: { technical: { status: String, explanation: String }, time: { status: String, explanation: String }, budget: { status: String, explanation: String }, team: { status: String, explanation: String }, skills: { status: String, explanation: String } }, buildRecommendation: { verdict: String, reasonToBuild: String, biggestConcern: String, validateFirst: String }, developmentPlan: [String], evaluation: { feasibility: [{ label: String, status: String, explanation: String }], recommendation: { verdict: String, strongestReason: String, biggestConcern: String, validateFirst: String }, developmentPlan: [String] }
}, { timestamps: true, versionKey: false });

export default mongoose.model('ProjectIdea', projectIdeaSchema);
