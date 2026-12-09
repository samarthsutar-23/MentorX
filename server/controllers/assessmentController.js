import mongoose from 'mongoose';
import AppError from '../utils/AppError.js';
import { advanceAdaptiveQuiz, answerAdaptiveQuizQuestion, getAssessment, listAssessments, revealPredictionMutation, runCode, startAssessment, submitAssessment, toPublicAssessment } from '../services/assessmentService.js';
import { requestVerifiedScoreAggregation } from '../services/verifiedSkillService.js';
import VerifiedSkillScore from '../models/VerifiedSkillScore.js';
import AssessmentCycle from '../models/AssessmentCycle.js';

const requireId = (id) => { if (!mongoose.isValidObjectId(id)) throw new AppError('Assessment not found.', 404); };

export const createAssessment = async (req, res, next) => { try {
  const assessment = await startAssessment(req.user._id, req.body || {});
  res.status(201).json({ success: true, assessment: toPublicAssessment(assessment) });
} catch (error) {
  // Provider diagnostics are emitted by geminiClient after redaction. This adds
  // route context without logging skills, prompts, identities, or credentials.
  if (error?.statusCode >= 500) console.warn('Assessment generation failed.', { module: req.body?.module, statusCode: error.statusCode, errorName: error.name });
  next(error);
} };
export const getOneAssessment = async (req, res, next) => { try {
  requireId(req.params.id); const assessment = await getAssessment(req.user._id, req.params.id);
  res.json({ success: true, assessment: toPublicAssessment(assessment) });
} catch (error) { next(error); } };
export const getAssessments = async (req, res, next) => { try {
  const [assessments, cycles] = await Promise.all([
    listAssessments(req.user._id),
    AssessmentCycle.find({ owner: req.user._id }).sort({ createdAt: -1 }).select('skill normalizedSkill status finalizedAt aggregation createdAt')
  ]);
  res.json({ success: true, assessments: assessments.map(toPublicAssessment), cycles });
} catch (error) { next(error); } };
export const executeAssessmentCode = async (req, res, next) => { try {
  const result = await runCode(req.body || {}); res.json({ success: true, result });
} catch (error) { next(error); } };
export const revealPrediction = async (req, res, next) => { try {
  requireId(req.params.id); const result = await revealPredictionMutation(req.user._id, req.params.id, req.body || {});
  res.json({ success: true, ...result });
} catch (error) { next(error); } };
export const submit = async (req, res, next) => { try {
  requireId(req.params.id); const result = await submitAssessment(req.user._id, req.params.id, req.body?.answers);
  res.json({ success: true, assessment: toPublicAssessment(result.assessment), aggregation: result.aggregation });
} catch (error) { next(error); } };
export const answerAdaptiveQuiz = async (req, res, next) => { try {
  requireId(req.params.id); const result = await answerAdaptiveQuizQuestion(req.user._id, req.params.id, req.body || {});
  res.json({ success: true, ...result });
} catch (error) { next(error); } };
export const nextAdaptiveQuizQuestion = async (req, res, next) => { try {
  requireId(req.params.id); const result = await advanceAdaptiveQuiz(req.user._id, req.params.id);
  res.json({ success: true, ...result, assessment: result.assessment ? toPublicAssessment(result.assessment) : undefined });
} catch (error) { next(error); } };
export const retryAggregation = async (req, res, next) => { try {
  if (!mongoose.isValidObjectId(req.params.cycleId)) throw new AppError('Assessment cycle not found.', 404);
  const aggregation = await requestVerifiedScoreAggregation(req.user._id, req.params.cycleId);
  res.json({ success: true, aggregation });
} catch (error) { next(error); } };
export const getVerifiedSkills = async (req, res, next) => { try {
  const verifiedSkills = await VerifiedSkillScore.find({ owner: req.user._id }).sort({ calculatedAt: -1 });
  res.json({ success: true, verifiedSkills });
} catch (error) { next(error); } };
