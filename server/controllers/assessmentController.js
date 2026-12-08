import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import AssessmentResult from '../models/AssessmentResult.js';
import AppError from '../utils/AppError.js';
import { ASSESSMENT_CATALOG_VERSION } from '../services/assessmentCatalog.js';
import { evaluateAssessmentMvp, getAssessmentMvpCatalog } from '../services/assessmentMvpService.js';

const publicResult = (result, replayed = false) => ({
  id: String(result._id),
  cycleId: String(result.cycleId),
  skill: { id: result.skillId, name: result.skillName },
  catalogVersion: result.catalogVersion,
  sections: result.sections,
  overallScore: result.overallScore,
  proficiency: result.proficiency,
  createdAt: result.createdAt,
  replayed,
});

const requestHash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const validateIdempotencyKey = (value) => typeof value === 'string' && value.trim().length >= 8 && value.trim().length <= 120;

export const getAssessmentCatalog = (req, res, next) => {
  try {
    res.json({ success: true, ...getAssessmentMvpCatalog(req.query.skillId) });
  } catch (error) { next(error); }
};

export const getAssessmentResults = async (req, res, next) => {
  try {
    const results = await AssessmentResult.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, results: results.map((result) => publicResult(result)) });
  } catch (error) { next(error); }
};

export const submitAssessment = async (req, res, next) => {
  try {
    const body = req.body || {};
    const allowedKeys = new Set(['skillId', 'submissionKey', 'answers']);
    if (Object.keys(body).some((key) => !allowedKeys.has(key))) throw new AppError('Only skillId, submissionKey, and answers may be submitted.', 400);
    if (!validateIdempotencyKey(body.submissionKey)) throw new AppError('A valid submission key is required.', 400);

    const evaluated = evaluateAssessmentMvp({ skillId: body.skillId, answers: body.answers });
    const normalizedPayload = { skillId: evaluated.skill.id, answers: evaluated.normalizedAnswers };
    const payloadHash = requestHash(normalizedPayload);
    const key = body.submissionKey.trim();
    const prior = await AssessmentResult.findOne({ userId: req.user._id, idempotencyKey: key }).select('+payloadHash');
    if (prior) {
      if (prior.payloadHash !== payloadHash) throw new AppError('This submission key was already used for different answers.', 409);
      return res.json({ success: true, result: publicResult(prior, true) });
    }

    const result = await AssessmentResult.create({
      userId: req.user._id,
      cycleId: new mongoose.Types.ObjectId(),
      skillId: evaluated.skill.id,
      skillName: evaluated.skill.name,
      catalogVersion: ASSESSMENT_CATALOG_VERSION,
      sections: evaluated.sections,
      overallScore: evaluated.overallScore,
      proficiency: evaluated.proficiency,
      idempotencyKey: key,
      payloadHash,
    });
    res.status(201).json({ success: true, result: publicResult(result) });
  } catch (error) {
    if (error?.code === 11000 && req.user?._id && req.body?.submissionKey) {
      try {
        const prior = await AssessmentResult.findOne({ userId: req.user._id, idempotencyKey: req.body.submissionKey.trim() }).select('+payloadHash');
        const replayEvaluation = evaluateAssessmentMvp({ skillId: req.body.skillId, answers: req.body.answers });
        const replayHash = requestHash({ skillId: replayEvaluation.skill.id, answers: replayEvaluation.normalizedAnswers });
        if (prior && prior.payloadHash === replayHash) {
          return res.json({ success: true, result: publicResult(prior, true) });
        }
        if (prior) return next(new AppError('This submission key was already used for different answers.', 409));
      } catch (replayError) {
        return next(replayError);
      }
    }
    next(error);
  }
};
