import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ASSESSMENT_CATALOG_VERSION,
  ASSESSMENT_MODULES,
  DEFAULT_ASSESSMENT_POLICY,
  getAssessmentCatalog,
  getAssessmentPolicy,
  proficiencyForScore,
  validateAssessmentModules,
} from './assessmentCatalog.js';

test('exposes the four approved modules with fixed weights totaling 100', () => {
  assert.equal(ASSESSMENT_CATALOG_VERSION, 1);
  assert.deepEqual(ASSESSMENT_MODULES.map(({ id, weight }) => [id, weight]), [
    ['adaptive_quiz', 20], ['coding', 35], ['code_prediction', 20], ['conceptual', 25],
  ]);
  assert.equal(validateAssessmentModules(), true);
});

test('rejects missing, duplicate, unknown, or changed-weight modules', () => {
  assert.throws(() => validateAssessmentModules(ASSESSMENT_MODULES.slice(1)), /exactly the four/i);
  assert.throws(() => validateAssessmentModules([...ASSESSMENT_MODULES.slice(0, 3), ASSESSMENT_MODULES[0]]), /unknown or duplicate/i);
  assert.throws(() => validateAssessmentModules(ASSESSMENT_MODULES.map((module) => module.id === 'coding' ? { ...module, weight: 30 } : module)), /approved fixed weight/i);
  assert.throws(() => validateAssessmentModules(ASSESSMENT_MODULES.map((module) => module.id === 'coding' ? { ...module, weight: Number.NaN } : module)), /approved fixed weight/i);
});

test('maps exact proficiency boundaries and rejects invalid scores', () => {
  assert.equal(proficiencyForScore(0), 'Beginner');
  assert.equal(proficiencyForScore(49.99), 'Beginner');
  assert.equal(proficiencyForScore(50), 'Intermediate');
  assert.equal(proficiencyForScore(74.99), 'Intermediate');
  assert.equal(proficiencyForScore(75), 'Advanced');
  assert.equal(proficiencyForScore(100), 'Advanced');
  assert.equal(proficiencyForScore(-0.01), null);
  assert.equal(proficiencyForScore(100.01), null);
  assert.equal(proficiencyForScore(Number.NaN), null);
});

test('uses approved defaults and permits bounded environment configuration', () => {
  assert.deepEqual(getAssessmentPolicy({}), DEFAULT_ASSESSMENT_POLICY);
  assert.deepEqual(getAssessmentPolicy({ ASSESSMENT_CYCLE_EXPIRY_DAYS: '30', ASSESSMENT_MAX_ATTEMPTS_PER_MODULE: '5' }), {
    cycleExpiryDays: 30,
    maxAttemptsPerModule: 5,
  });
  assert.deepEqual(getAssessmentCatalog({}).policy, DEFAULT_ASSESSMENT_POLICY);
});

test('rejects invalid or out-of-range policy configuration', () => {
  assert.throws(() => getAssessmentPolicy({ ASSESSMENT_CYCLE_EXPIRY_DAYS: '0' }), /ASSESSMENT_CYCLE_EXPIRY_DAYS/);
  assert.throws(() => getAssessmentPolicy({ ASSESSMENT_CYCLE_EXPIRY_DAYS: '1.5' }), /ASSESSMENT_CYCLE_EXPIRY_DAYS/);
  assert.throws(() => getAssessmentPolicy({ ASSESSMENT_MAX_ATTEMPTS_PER_MODULE: '21' }), /ASSESSMENT_MAX_ATTEMPTS_PER_MODULE/);
});
