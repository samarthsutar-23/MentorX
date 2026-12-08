import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Assessment from '../models/Assessment.js';
import AssessmentCycle from '../models/AssessmentCycle.js';
import VerifiedSkillScore from '../models/VerifiedSkillScore.js';
import { initializeAssessmentIndexes } from '../config/assessmentIndexes.js';
import { createAggregationRecoveryWorker } from './aggregationRecoveryWorker.js';

const modules = ['adaptive-quiz', 'coding', 'prediction', 'conceptual'];
const makeCycle = async (owner, skill, aggregation = { status: 'idle' }) => {
  const cycle = await AssessmentCycle.create({ owner, skill, normalizedSkill: skill.toLowerCase(), aggregation });
  await Assessment.insertMany(modules.map((module) => ({
    owner, cycleId: cycle._id, module, skill, normalizedSkill: skill.toLowerCase(), difficulty: 'Medium',
    questionCount: 1, durationMinutes: 30, startedAt: new Date(), expiresAt: new Date(Date.now() + 60_000),
    status: 'submitted', score: 80, report: { completedAt: new Date() }, questions: [], answers: []
  })));
  return cycle;
};

test('MongoDB integration: recovery workers atomically recover idle and expired leases without duplicate scores', async (t) => {
  let server;
  try {
    server = await MongoMemoryServer.create();
    await mongoose.connect(server.getUri());
  } catch (error) {
    if (mongoose.connection.readyState) await mongoose.disconnect();
    await server?.stop();
    t.skip(`mongodb-memory-server unavailable: ${error.message}`);
    return;
  }
  try {
    await initializeAssessmentIndexes();
    const owner = new mongoose.Types.ObjectId();
    const idle = await makeCycle(owner, 'React');
    const stale = await makeCycle(owner, 'Vue', { status: 'processing', attempts: 1, leaseExpiresAt: new Date(Date.now() - 1000) });
    const one = createAggregationRecoveryWorker({ batchSize: 10, intervalMs: 60_000, leaseMs: 1_000, maxAttempts: 5 });
    const two = createAggregationRecoveryWorker({ batchSize: 10, intervalMs: 60_000, leaseMs: 1_000, maxAttempts: 5 });
    await Promise.all([one.runOnce(), two.runOnce()]);
    assert.equal(await VerifiedSkillScore.countDocuments({ owner }), 2);
    assert.equal(await VerifiedSkillScore.countDocuments({ cycleId: idle._id }), 1);
    assert.equal(await VerifiedSkillScore.countDocuments({ cycleId: stale._id }), 1);
    assert.equal((await AssessmentCycle.findById(idle._id)).status, 'finalized');
    assert.equal((await AssessmentCycle.findById(stale._id)).status, 'finalized');
    await one.stop(); await two.stop();
  } finally {
    if (mongoose.connection.readyState) await mongoose.disconnect();
    await server.stop();
  }
});
