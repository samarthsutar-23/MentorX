import crypto from 'node:crypto';
import Assessment from '../models/Assessment.js';
import AssessmentCycle from '../models/AssessmentCycle.js';
import VerifiedSkillScore from '../models/VerifiedSkillScore.js';
import AppError from '../utils/AppError.js';

export const COMPONENT_WEIGHTS = Object.freeze({ 'adaptive-quiz': 0.20, coding: 0.35, prediction: 0.20, conceptual: 0.25 });
const componentNames = Object.keys(COMPONENT_WEIGHTS);
const positiveInteger = (value, fallback, maximum) => {
  if (value === undefined || value === '') return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= maximum ? parsed : fallback;
};
export const aggregationWorkerConfig = () => ({
  intervalMs: positiveInteger(process.env.ASSESSMENT_AGGREGATION_WORKER_INTERVAL_SECONDS, 30, 3600) * 1000,
  batchSize: positiveInteger(process.env.ASSESSMENT_AGGREGATION_WORKER_BATCH_SIZE, 20, 100),
  leaseMs: positiveInteger(process.env.ASSESSMENT_AGGREGATION_LEASE_SECONDS, 60, 600) * 1000,
  maxAttempts: positiveInteger(process.env.ASSESSMENT_AGGREGATION_MAX_ATTEMPTS, 5, 20),
  retryBaseMs: positiveInteger(process.env.ASSESSMENT_AGGREGATION_RETRY_BASE_SECONDS, 30, 3600) * 1000,
});
export const normalizeSkillName = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
const threshold = (name, fallback) => {
  const value = Number(process.env[name]); return Number.isFinite(value) && value >= 0 && value <= 100 ? value : fallback;
};
export const proficiencyForScore = score => {
  const beginnerMax = threshold('VERIFIED_SKILL_BEGINNER_MAX', 49);
  const intermediateMax = Math.max(beginnerMax, threshold('VERIFIED_SKILL_INTERMEDIATE_MAX', 74));
  return score <= beginnerMax ? 'Beginner' : score <= intermediateMax ? 'Intermediate' : 'Advanced';
};
export const calculateWeightedScore = componentScores => {
  if (!componentScores || componentNames.some(name => !Number.isFinite(componentScores[name]) || componentScores[name] < 0 || componentScores[name] > 100)) throw new AppError('All four valid component scores are required.', 400);
  return Math.round(componentNames.reduce((total, name) => total + componentScores[name] * COMPONENT_WEIGHTS[name], 0) * 100) / 100;
};
const clamp = value => Math.max(0, Math.min(1, Number(value) || 0));
const ratio = (items, predicate) => items.length ? items.filter(predicate).length / items.length : 0;
export const calculateAssessmentCoverage = assessments => Math.round(componentNames.filter(module => assessments.some(item => item.module === module && item.status === 'submitted')).length / componentNames.length * 100);

// This is an evidence-quality index, not a calibrated probability or a proxy for skill score.
// It uses only persisted assessment artifacts and deliberately never consumes `score`.
export const calculateConfidenceEvidence = (assessments) => {
  const byModule = Object.fromEntries(componentNames.map(module => [module, assessments.filter(item => item.module === module)]));
  const quiz = byModule['adaptive-quiz']; const coding = byModule.coding; const prediction = byModule.prediction; const conceptual = byModule.conceptual;
  const quizQuestions = quiz.flatMap(item => item.questions || []);
  const quizBreadth = clamp((Math.min(quizQuestions.length / 5, 1) + Math.min(new Set(quizQuestions.map(question => question.difficulty).filter(Boolean)).size / 3, 1)) / 2);
  const codingTests = coding.flatMap(item => item.questions || []).flatMap(question => question.hiddenTests || []);
  const codingBreadth = clamp(codingTests.length / 9);
  const predictionBreadth = prediction.length ? 1 : 0;
  const conceptualBreadth = clamp(conceptual.reduce((total, item) => total + (item.questions?.length || 0), 0) / 3);
  const breadth = 0.20 * quizBreadth + 0.35 * codingBreadth + 0.20 * predictionBreadth + 0.25 * conceptualBreadth;

  const codingResults = coding.flatMap(item => item.answers || []).flatMap(answer => answer.results || []);
  const codingExecution = codingTests.length && codingResults.length === codingTests.length ? ratio(codingResults, result => result.status === 'Accepted') : 0;
  const predictionExecution = prediction.length ? ratio(prediction.flatMap(item => item.answers || []), answer => Boolean(answer.originalCodeExecuted && answer.originalCodeMatchesOutput && answer.modifiedCodeRuns)) : 0;
  const executionValidity = 0.60 * codingExecution + 0.40 * predictionExecution;

  const conceptualAnswers = conceptual.flatMap(item => item.answers || []);
  const conceptualEvaluation = conceptualAnswers.length ? ratio(conceptualAnswers, answer => typeof answer.answer === 'string' && answer.answer.trim().length >= 120 && Number.isFinite(answer.score) && typeof answer.feedback === 'string' && answer.feedback.trim().length > 0) : 0;
  const integrity = assessments.length === componentNames.length && new Set(assessments.map(item => String(item._id))).size === componentNames.length && assessments.every(item => item.status === 'submitted' && item.report?.completedAt) ? 1 : 0;
  const confidence = Math.round(100 * (0.40 * breadth + 0.35 * executionValidity + 0.15 * conceptualEvaluation + 0.10 * integrity));
  return {
    confidence: Math.max(0, Math.min(100, confidence)),
    methodology: 'evidence-quality-v1',
    details: {
      label: 'Provisional evidence quality',
      breadth: Math.round(breadth * 100),
      executionValidity: Math.round(executionValidity * 100),
      conceptualEvaluation: Math.round(conceptualEvaluation * 100),
      integrity: Math.round(integrity * 100),
      weights: { breadth: 40, executionValidity: 35, conceptualEvaluation: 15, integrity: 10 }
    }
  };
};
export const calculateConfidence = assessments => calculateConfidenceEvidence(assessments).confidence;

export const validateCycleComponents = ({ cycle, owner, assessments }) => {
  if (!cycle || String(cycle.owner) !== String(owner)) throw new AppError('Assessment cycle not found.', 404);
  if (cycle.status !== 'collecting') throw new AppError('This assessment cycle is no longer accepting components.', 409);
  if (!Array.isArray(assessments) || assessments.length !== componentNames.length) return null;
  const modules = new Set();
  for (const assessment of assessments) {
    if (String(assessment.owner) !== String(owner) || String(assessment.cycleId) !== String(cycle._id) || assessment.normalizedSkill !== cycle.normalizedSkill || assessment.status !== 'submitted' || !Number.isFinite(assessment.score) || !assessment.report?.completedAt || !componentNames.includes(assessment.module) || modules.has(assessment.module)) return null;
    modules.add(assessment.module);
  }
  return componentNames.map(module => assessments.find(assessment => assessment.module === module));
};

export const cycleKeyFor = cycle => crypto.createHash('sha256').update(`assessment-cycle:${String(cycle._id)}`).digest('hex');

const aggregationSummary = (cycle, score = null) => ({
  status: cycle.aggregation?.status || 'idle',
  attempts: cycle.aggregation?.attempts || 0,
  verifiedScoreId: score?._id || null,
  lastError: cycle.aggregation?.lastError || '',
});

export const requestVerifiedScoreAggregation = async (owner, cycleId, options = {}) => {
  const now = new Date();
  const leaseExpiresAt = new Date(now.getTime() + (options.leaseMs || aggregationWorkerConfig().leaseMs));
  const cycle = await AssessmentCycle.findOne({ _id: cycleId, owner });
  if (!cycle) throw new AppError('Assessment cycle not found.', 404);
  if (cycle.status === 'finalized') {
    const score = await VerifiedSkillScore.findOne({ cycleId: cycle._id, owner });
    await AssessmentCycle.updateOne({ _id: cycle._id, owner }, { $set: { 'aggregation.status': 'completed', 'aggregation.completedAt': cycle.finalizedAt || now, 'aggregation.leaseExpiresAt': null, 'aggregation.lastError': '', 'aggregation.nextRetryAt': null } });
    return { status: 'completed', attempts: cycle.aggregation?.attempts || 0, verifiedScoreId: score?._id || null, lastError: '' };
  }
  if (cycle.status !== 'collecting') return aggregationSummary(cycle);
  const claimed = await AssessmentCycle.findOneAndUpdate(
    {
      _id: cycle._id, owner, status: 'collecting',
      $or: [
        { 'aggregation.status': { $in: ['idle', 'pending', 'failed'] } },
        { 'aggregation.status': 'processing', 'aggregation.leaseExpiresAt': { $lte: now } }
      ]
    },
    { $set: { 'aggregation.status': 'processing', 'aggregation.lastAttemptAt': now, 'aggregation.leaseExpiresAt': leaseExpiresAt, 'aggregation.lastError': '', 'aggregation.nextRetryAt': null }, $inc: { 'aggregation.attempts': 1 } },
    { new: true }
  );
  if (!claimed) {
    const current = await AssessmentCycle.findOne({ _id: cycle._id, owner });
    return aggregationSummary(current || cycle);
  }
  try {
    const score = await createVerifiedSkillScore(owner, claimed._id);
    if (!score) {
      await AssessmentCycle.updateOne({ _id: claimed._id, owner, 'aggregation.status': 'processing' }, { $set: { 'aggregation.status': 'pending', 'aggregation.leaseExpiresAt': null, 'aggregation.nextRetryAt': null } });
      return { status: 'pending', attempts: (claimed.aggregation?.attempts || 0), verifiedScoreId: null, lastError: '' };
    }
    await AssessmentCycle.updateOne({ _id: claimed._id, owner }, { $set: { 'aggregation.status': 'completed', 'aggregation.completedAt': new Date(), 'aggregation.leaseExpiresAt': null, 'aggregation.lastError': '', 'aggregation.nextRetryAt': null } });
    return { status: 'completed', attempts: (claimed.aggregation?.attempts || 0), verifiedScoreId: score._id, lastError: '' };
  } catch (error) {
    // Aggregation state is returned to its owner, so do not persist provider or
    // database diagnostics that could be surfaced by the cycle-status endpoint.
    const message = 'Verified-skill aggregation will be retried.';
    const retryDelay = Math.min(60 * 60_000, aggregationWorkerConfig().retryBaseMs * (2 ** Math.min((claimed.aggregation?.attempts || 1) - 1, 8)));
    await AssessmentCycle.updateOne({ _id: claimed._id, owner, 'aggregation.status': 'processing' }, { $set: { 'aggregation.status': 'failed', 'aggregation.leaseExpiresAt': null, 'aggregation.lastError': message, 'aggregation.nextRetryAt': new Date(Date.now() + retryDelay) } });
    return { status: 'failed', attempts: (claimed.aggregation?.attempts || 0), verifiedScoreId: null, lastError: message };
  }
};

export const createVerifiedSkillScore = async (owner, cycleId) => {
  const cycle = await AssessmentCycle.findOne({ _id: cycleId, owner });
  if (!cycle) return null;
  if (cycle.status === 'finalized') return VerifiedSkillScore.findOne({ cycleId: cycle._id, owner });
  if (cycle.status !== 'collecting') return null;
  const assessments = await Assessment.find({ owner, cycleId: cycle._id, module: { $in: componentNames } });
  const selected = validateCycleComponents({ cycle, owner, assessments });
  if (!selected) return null;
  const componentScores = Object.fromEntries(selected.map(item => [item.module, item.score]));
  const assessmentIds = selected.map(item => item._id);
  const cycleKey = cycleKeyFor(cycle);
  const existing = await VerifiedSkillScore.findOne({ cycleId: cycle._id });
  if (existing) {
    await AssessmentCycle.updateOne({ _id: cycle._id, owner, status: 'collecting' }, { $set: { status: 'finalized', finalizedAt: existing.calculatedAt || new Date() } });
    return existing;
  }
  const overallScore = calculateWeightedScore(componentScores);
  const assessmentCoverage = calculateAssessmentCoverage(selected);
  const confidenceEvidence = calculateConfidenceEvidence(selected);
  try {
    const verified = await VerifiedSkillScore.create({ owner, skill: cycle.skill, normalizedSkill: cycle.normalizedSkill, cycleId: cycle._id, overallScore, proficiency: proficiencyForScore(overallScore), confidence: confidenceEvidence.confidence, assessmentCoverage, confidenceMethodology: confidenceEvidence.methodology, confidenceDetails: confidenceEvidence.details, assessmentIds, componentScores, scoringVersion: 1, calculatedAt: new Date(), cycleKey });
    await AssessmentCycle.updateOne({ _id: cycle._id, owner, status: 'collecting' }, { $set: { status: 'finalized', finalizedAt: new Date() } });
    return verified;
  } catch (error) {
    if (error?.code === 11000) {
      const existingScore = await VerifiedSkillScore.findOne({ cycleId: cycle._id });
      if (existingScore) await AssessmentCycle.updateOne({ _id: cycle._id, owner, status: 'collecting' }, { $set: { status: 'finalized', finalizedAt: existingScore.calculatedAt || new Date() } });
      return existingScore;
    }
    throw error;
  }
};

export const verifiedSkillsForUsers = async (userIds) => {
  const records = await VerifiedSkillScore.find({ owner: { $in: userIds } }).sort({ calculatedAt: -1 }).lean();
  const byUser = new Map();
  for (const record of records) {
    const key = String(record.owner); const current = byUser.get(key) || new Map();
    if (!current.has(record.normalizedSkill)) current.set(record.normalizedSkill, record);
    byUser.set(key, current);
  }
  return byUser;
};
