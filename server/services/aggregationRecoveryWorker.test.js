import test from 'node:test';
import assert from 'node:assert/strict';
import Assessment from '../models/Assessment.js';
import AssessmentCycle from '../models/AssessmentCycle.js';
import { aggregationWorkerConfig } from './verifiedSkillService.js';
import { createAggregationRecoveryWorker, cycleHasAllSubmittedComponents } from './aggregationRecoveryWorker.js';

test('recovery worker keeps safe defaults for malformed configuration and can stop cleanly', async () => {
  const previous = process.env.ASSESSMENT_AGGREGATION_WORKER_INTERVAL_SECONDS;
  process.env.ASSESSMENT_AGGREGATION_WORKER_INTERVAL_SECONDS = '0x20';
  const originalCycleFind = AssessmentCycle.find;
  AssessmentCycle.find = () => ({ sort() { return this; }, limit: async () => [] });
  try {
    assert.equal(aggregationWorkerConfig().intervalMs, 30_000);
    const worker = createAggregationRecoveryWorker({ intervalMs: 5, batchSize: 1 });
    worker.start();
    await worker.stop();
    assert.equal(worker.running, false);
  } finally {
    AssessmentCycle.find = originalCycleFind;
    if (previous === undefined) delete process.env.ASSESSMENT_AGGREGATION_WORKER_INTERVAL_SECONDS;
    else process.env.ASSESSMENT_AGGREGATION_WORKER_INTERVAL_SECONDS = previous;
  }
});

test('recovery worker excludes incomplete cycles before claiming an aggregation lease', async () => {
  const originalFind = Assessment.find;
  Assessment.find = async () => [{ _id: 'quiz', owner: 'user', cycleId: 'cycle', normalizedSkill: 'react', module: 'adaptive-quiz', status: 'submitted', score: 90, report: { completedAt: new Date() } }];
  try {
    const ready = await cycleHasAllSubmittedComponents({ _id: 'cycle', owner: 'user', normalizedSkill: 'react', status: 'collecting' });
    assert.equal(ready, false);
  } finally { Assessment.find = originalFind; }
});
