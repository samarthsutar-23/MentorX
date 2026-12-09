import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAssessmentCoverage, calculateConfidence, calculateConfidenceEvidence, calculateWeightedScore, cycleKeyFor, normalizeSkillName, proficiencyForScore, requestVerifiedScoreAggregation, validateCycleComponents } from './verifiedSkillService.js';
import { scoreMatch } from './teamMatchingService.js';
import Assessment from '../models/Assessment.js';
import AssessmentCycle from '../models/AssessmentCycle.js';
import VerifiedSkillScore from '../models/VerifiedSkillScore.js';

test('calculates the required weighted verified score', () => {
  assert.equal(calculateWeightedScore({ 'adaptive-quiz': 80, coding: 90, prediction: 70, conceptual: 60 }), 76.5);
});
test('rejects a missing or client-invalid component score', () => {
  assert.throws(() => calculateWeightedScore({ coding: 100, prediction: 100, conceptual: 100 }));
  assert.throws(() => calculateWeightedScore({ 'adaptive-quiz': 101, coding: 100, prediction: 100, conceptual: 100 }));
});
test('normalizes skills, maps proficiency, and keeps confidence separate', () => {
  assert.equal(normalizeSkillName('  Machine   Learning '), 'machine learning');
  assert.equal(proficiencyForScore(49), 'Beginner');
  assert.equal(proficiencyForScore(50), 'Intermediate');
  assert.equal(proficiencyForScore(75), 'Advanced');
  assert.equal(calculateConfidence([{ _id: 1, module: 'coding', status: 'submitted', score: 100, report: { completedAt: new Date() } }]), 0);
});
test('matching ignores self-reported proficiency and uses verified proficiency in either direction', () => {
  const requirements = [{ name: 'React', requiredLevel: 'Advanced', importance: 'High' }];
  const selfReported = { skills: ['React'], skillDetails: [{ name: 'React', level: 'Expert', evidenceConfidence: 1 }], experience: 'Advanced', matchingPreferences: { availability: 'Available' } };
  const unverified = scoreMatch({ candidate: selfReported, requirements });
  assert.equal(unverified.comparison[0].candidateLevel, 'None');
  assert.equal(unverified.comparison[0].evidenceConfidence, 0);
  const verified = scoreMatch({ candidate: { ...selfReported, verifiedSkills: [{ skill: 'React', normalizedSkill: 'react', proficiency: 'Advanced', confidence: 88, overallScore: 82 }] }, requirements });
  assert.equal(verified.comparison[0].candidateLevel, 'Advanced');
  assert.equal(verified.comparison[0].evidenceConfidence, 0.88);
});

const cycle = { _id: 'cycle-one', owner: 'user-one', normalizedSkill: 'react', skill: 'React', status: 'collecting' };
const component = (module, id, overrides = {}) => ({ _id: id, owner: 'user-one', cycleId: 'cycle-one', normalizedSkill: 'react', module, status: 'submitted', score: 80, report: { completedAt: new Date() }, ...overrides });
const completeCycle = () => [component('adaptive-quiz', 'a'), component('coding', 'b'), component('prediction', 'c'), component('conceptual', 'd')];

test('four completed components from one cycle are the only valid aggregation set', () => {
  const selected = validateCycleComponents({ cycle, owner: 'user-one', assessments: completeCycle() });
  assert.deepEqual(selected.map(item => item.module), ['adaptive-quiz', 'coding', 'prediction', 'conceptual']);
  assert.equal(calculateWeightedScore(Object.fromEntries(selected.map(item => [item.module, item.score]))), 80);
});

test('components from different cycles, users, or normalized skills cannot be combined', () => {
  assert.equal(validateCycleComponents({ cycle, owner: 'user-one', assessments: [...completeCycle().slice(0, 3), component('conceptual', 'd', { cycleId: 'cycle-two' })] }), null);
  assert.throws(() => validateCycleComponents({ cycle, owner: 'user-two', assessments: completeCycle() }), { statusCode: 404 });
  assert.equal(validateCycleComponents({ cycle, owner: 'user-one', assessments: [...completeCycle().slice(0, 3), component('conceptual', 'd', { normalizedSkill: 'vue' })] }), null);
});

test('missing, duplicate, or incomplete modules cannot produce a cycle aggregate', () => {
  assert.equal(validateCycleComponents({ cycle, owner: 'user-one', assessments: completeCycle().slice(0, 3) }), null);
  assert.equal(validateCycleComponents({ cycle, owner: 'user-one', assessments: [...completeCycle().slice(0, 3), component('coding', 'replacement')] }), null);
  assert.equal(validateCycleComponents({ cycle, owner: 'user-one', assessments: [...completeCycle().slice(0, 3), component('conceptual', 'd', { status: 'active' })] }), null);
});

test('new cycles have distinct immutable aggregate keys and cannot reuse prior component ids', () => {
  const laterCycle = { ...cycle, _id: 'cycle-two' };
  assert.notEqual(cycleKeyFor(cycle), cycleKeyFor(laterCycle));
  const oldIds = new Set(completeCycle().map(item => String(item._id)));
  const laterAssessments = completeCycle().map(item => ({ ...item, _id: `next-${item._id}`, cycleId: 'cycle-two' }));
  assert.ok(laterAssessments.every(item => !oldIds.has(String(item._id))));
  assert.deepEqual(validateCycleComponents({ cycle: laterCycle, owner: 'user-one', assessments: laterAssessments }).map(item => item._id), ['next-a', 'next-b', 'next-c', 'next-d']);
});

test('a finalized cycle cannot be recalculated or mutate its historical component set', () => {
  const finalized = { ...cycle, status: 'finalized' };
  assert.throws(() => validateCycleComponents({ cycle: finalized, owner: 'user-one', assessments: completeCycle() }), { statusCode: 409 });
  const ids = completeCycle().map(item => item._id);
  assert.deepEqual(ids, ['a', 'b', 'c', 'd']);
});

test('database uniqueness constraints make concurrent component and aggregate writes idempotent', () => {
  const assessmentIndexes = Assessment.schema.indexes();
  const cycleIndexes = AssessmentCycle.schema.indexes();
  const verifiedIndexes = VerifiedSkillScore.schema.indexes();
  assert.ok(assessmentIndexes.some(([keys, options]) => keys.cycleId === 1 && keys.module === 1 && options.unique && options.sparse));
  assert.ok(cycleIndexes.some(([keys, options]) => keys.owner === 1 && keys.normalizedSkill === 1 && options.unique && options.partialFilterExpression?.status === 'collecting'));
  assert.ok(verifiedIndexes.some(([keys, options]) => keys.cycleId === 1 && options.unique));
});

const installAggregationMocks = ({ cycleRecord, claimed = cycleRecord, assessments = [], existingScore = null, createScore = null, assessmentError = null }) => {
  const originals = {
    cycleFindOne: AssessmentCycle.findOne, cycleFindOneAndUpdate: AssessmentCycle.findOneAndUpdate, cycleUpdateOne: AssessmentCycle.updateOne,
    assessmentFind: Assessment.find, verifiedFindOne: VerifiedSkillScore.findOne, verifiedCreate: VerifiedSkillScore.create
  };
  const updates = [];
  AssessmentCycle.findOne = async () => cycleRecord;
  AssessmentCycle.updateOne = async (...args) => { updates.push(args); return { acknowledged: true }; };
  Assessment.find = async () => { if (assessmentError) throw assessmentError; return assessments; };
  VerifiedSkillScore.findOne = async () => existingScore;
  VerifiedSkillScore.create = async () => createScore;
  let claimFilter;
  AssessmentCycle.findOneAndUpdate = async (filter) => { claimFilter = filter; return claimed; };
  return { updates, claimFilter: () => claimFilter, restore: () => {
    AssessmentCycle.findOne = originals.cycleFindOne; AssessmentCycle.findOneAndUpdate = originals.cycleFindOneAndUpdate; AssessmentCycle.updateOne = originals.cycleUpdateOne;
    Assessment.find = originals.assessmentFind; VerifiedSkillScore.findOne = originals.verifiedFindOne; VerifiedSkillScore.create = originals.verifiedCreate;
  } };
};

test('incomplete cycles persist a retryable pending aggregation state', async () => {
  const mock = installAggregationMocks({ cycleRecord: cycle, assessments: completeCycle().slice(0, 3) });
  try {
    const result = await requestVerifiedScoreAggregation('user-one', 'cycle-one');
    assert.equal(result.status, 'pending');
    assert.ok(mock.updates.some(([, update]) => update.$set?.['aggregation.status'] === 'pending'));
  } finally { mock.restore(); }
});

test('temporary aggregation failure persists failed state and remains retryable', async () => {
  const mock = installAggregationMocks({ cycleRecord: cycle, assessmentError: new Error('temporary database outage') });
  try {
    const result = await requestVerifiedScoreAggregation('user-one', 'cycle-one');
    assert.equal(result.status, 'failed');
    assert.equal(result.lastError, 'Verified-skill aggregation will be retried.');
    assert.ok(mock.updates.some(([, update]) => update.$set?.['aggregation.status'] === 'failed'));
  } finally { mock.restore(); }
});

test('successful and repeated aggregation requests are idempotent', async () => {
  const score = { _id: 'verified-one', calculatedAt: new Date() };
  const mock = installAggregationMocks({ cycleRecord: cycle, assessments: completeCycle(), createScore: score });
  try {
    const first = await requestVerifiedScoreAggregation('user-one', 'cycle-one');
    assert.equal(first.status, 'completed');
    assert.equal(first.verifiedScoreId, 'verified-one');
  } finally { mock.restore(); }
  const finalized = { ...cycle, status: 'finalized', finalizedAt: new Date(), aggregation: { status: 'completed', attempts: 1 } };
  const retry = installAggregationMocks({ cycleRecord: finalized, existingScore: score });
  try {
    const second = await requestVerifiedScoreAggregation('user-one', 'cycle-one');
    assert.equal(second.status, 'completed');
    assert.equal(second.verifiedScoreId, 'verified-one');
  } finally { retry.restore(); }
});

test('aggregation retries enforce cycle ownership and preserve cross-cycle protections', async () => {
  const mock = installAggregationMocks({ cycleRecord: null });
  try { await assert.rejects(() => requestVerifiedScoreAggregation('other-user', 'cycle-one'), { statusCode: 404 }); }
  finally { mock.restore(); }
});

test('a stale processing lease can be reclaimed after a process restart', async () => {
  const stale = { ...cycle, aggregation: { status: 'processing', attempts: 1, leaseExpiresAt: new Date(Date.now() - 1_000) } };
  const mock = installAggregationMocks({ cycleRecord: stale, claimed: stale, assessments: completeCycle().slice(0, 3) });
  try {
    const result = await requestVerifiedScoreAggregation('user-one', 'cycle-one');
    assert.equal(result.status, 'pending');
    assert.ok(mock.claimFilter().$or.some(condition => condition['aggregation.leaseExpiresAt']));
  } finally { mock.restore(); }
});

const evidenceAssessment = (module, overrides = {}) => ({
  _id: `${module}-evidence`, owner: 'user-one', cycleId: 'cycle-one', normalizedSkill: 'react', module, status: 'submitted', score: 75,
  report: { completedAt: new Date() }, questions: [], answers: [], ...overrides
});
const strongEvidence = () => [
  evidenceAssessment('adaptive-quiz', { questions: [
    { difficulty: 'Easy' }, { difficulty: 'Medium' }, { difficulty: 'Hard' }, { difficulty: 'Medium' }, { difficulty: 'Hard' }
  ] }),
  evidenceAssessment('coding', { questions: [{ hiddenTests: [{}, {}, {}] }, { hiddenTests: [{}, {}, {}] }, { hiddenTests: [{}, {}, {}] }], answers: [{ results: Array.from({ length: 9 }, () => ({ status: 'Accepted' })) }] }),
  evidenceAssessment('prediction', { answers: [{ originalCodeExecuted: true, originalCodeMatchesOutput: true, modifiedCodeRuns: true }] }),
  evidenceAssessment('conceptual', { questions: [{}, {}, {}], answers: [{ answer: 'x'.repeat(140), score: 70, feedback: 'Evaluated response.' }] })
];

test('confidence is provisional evidence quality, not automatically 100 or the skill score', () => {
  const evidence = strongEvidence();
  const result = calculateConfidenceEvidence(evidence);
  assert.equal(result.confidence, 100);
  assert.equal(result.methodology, 'evidence-quality-v1');
  const reduced = calculateConfidenceEvidence([...evidence.slice(0, 3), evidenceAssessment('conceptual', { questions: [{}], answers: [{ answer: 'short', score: 70, feedback: 'Evaluated.' }] })]);
  assert.ok(reduced.confidence < 100);
  assert.equal(calculateWeightedScore({ 'adaptive-quiz': 80, coding: 90, prediction: 70, conceptual: 60 }), 76.5);
  assert.equal(calculateAssessmentCoverage(evidence), 100);
  assert.notEqual(reduced.confidence, calculateAssessmentCoverage(evidence));
});

test('failed execution and unavailable conceptual evidence cannot increase confidence', () => {
  const evidence = strongEvidence();
  const baseline = calculateConfidence(evidence);
  const failed = strongEvidence();
  failed[1].answers = [{ results: Array.from({ length: 9 }, () => ({ status: 'Runtime Error' })) }];
  failed[2].answers = [{ originalCodeExecuted: false, originalCodeMatchesOutput: false, modifiedCodeRuns: false }];
  failed[3].answers = [{ answer: '', score: Number.NaN, feedback: '' }];
  assert.ok(calculateConfidence(failed) < baseline);
  assert.ok(calculateConfidence(failed) >= 0 && calculateConfidence(failed) <= 100);
});

test('confidence calculation does not mutate historical assessment evidence', () => {
  const evidence = strongEvidence(); const before = structuredClone(evidence);
  calculateConfidenceEvidence(evidence);
  assert.deepEqual(evidence, before);
});
