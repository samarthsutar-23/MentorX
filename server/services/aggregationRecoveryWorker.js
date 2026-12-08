import Assessment from '../models/Assessment.js';
import AssessmentCycle from '../models/AssessmentCycle.js';
import { aggregationWorkerConfig, requestVerifiedScoreAggregation, validateCycleComponents } from './verifiedSkillService.js';

// This is deliberately polling and database-backed: each instance may poll, but
// only the conditional lease claim in requestVerifiedScoreAggregation can work.
export const cycleHasAllSubmittedComponents = async (cycle) => {
  const assessments = await Assessment.find({ owner: cycle.owner, cycleId: cycle._id, status: 'submitted' });
  return Boolean(validateCycleComponents({ cycle, owner: cycle.owner, assessments }));
};

export const createAggregationRecoveryWorker = (overrides = {}) => {
  const config = { ...aggregationWorkerConfig(), ...overrides };
  let timer = null;
  let running = false;
  const eligibleQuery = (now) => ({ status: 'collecting', $or: [
    { 'aggregation.status': 'idle' },
    { 'aggregation.status': 'pending' },
    { 'aggregation.status': 'failed', 'aggregation.attempts': { $lt: config.maxAttempts }, $or: [{ 'aggregation.nextRetryAt': null }, { 'aggregation.nextRetryAt': { $lte: now } }] },
    { 'aggregation.status': 'processing', 'aggregation.leaseExpiresAt': { $lte: now } },
  ] });
  const runOnce = async () => {
    if (running) return { skipped: true };
    running = true;
    try {
      const now = new Date();
      const cycles = await AssessmentCycle.find(eligibleQuery(now)).sort({ updatedAt: 1 }).limit(config.batchSize);
      const results = [];
      for (const cycle of cycles) {
        try {
          // Pending/idle cycles are only worth a claim after the final component;
          // stale processing leases are reclaimed to recover interrupted work.
          const staleLease = cycle.aggregation?.status === 'processing';
          if (!staleLease && !(await cycleHasAllSubmittedComponents(cycle))) continue;
          results.push(await requestVerifiedScoreAggregation(cycle.owner, cycle._id, { leaseMs: config.leaseMs }));
        } catch (error) {
          console.error(`Assessment aggregation recovery failed for cycle ${cycle._id}:`, error.message);
        }
      }
      return { processed: results.length, results };
    } finally { running = false; }
  };
  return {
    start() { if (!timer) { void runOnce(); timer = setInterval(() => { void runOnce(); }, config.intervalMs); } },
    async stop() { if (timer) clearInterval(timer); timer = null; while (running) await new Promise(resolve => setTimeout(resolve, 10)); },
    runOnce,
    get running() { return running; }
  };
};
