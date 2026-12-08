import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateAssessmentMvp, getAssessmentMvpCatalog } from './assessmentMvpService.js';

const answerKeysFor = (skillId) => {
  const keys = {
    javascript: { adaptive_quiz: ['b', 'a', 'c', 'b'], coding: ['b', 'a'], code_prediction: ['b', 'b'], conceptual: ['block scope and reassignment', 'strict equality avoids type coercion'] },
    python: { adaptive_quiz: ['b', 'a', 'a', 'c'], coding: ['b', 'a'], code_prediction: ['b', 'b'], conceptual: ['lists are mutable while tuples are immutable', '== compares values while is checks object identity'] },
  }[skillId];
  const catalog = getAssessmentMvpCatalog(skillId);
  return Object.fromEntries(catalog.sections.map((section) => [
    section.id,
    Object.fromEntries(section.items.map((question, index) => [question.id, keys[section.id][index]])),
  ]));
};

test('calculates all four section scores and weighted total on the server', () => {
  const result = evaluateAssessmentMvp({ skillId: 'javascript', answers: answerKeysFor('javascript') });
  assert.deepEqual(result.sections.map(({ weight, score }) => [weight, score]), [[20, 100], [35, 100], [20, 100], [25, 100]]);
  assert.equal(result.overallScore, 100);
  assert.equal(result.proficiency, 'Advanced');
  assert.equal(result.skill.id, 'javascript');
});

test('applies the fixed module weights to section percentages', () => {
  const answers = answerKeysFor('javascript');
  answers.adaptive_quiz.q1 = 'a';
  const result = evaluateAssessmentMvp({ skillId: 'javascript', answers });
  assert.equal(result.sections[0].score, 75);
  assert.equal(result.overallScore, 95);
  assert.equal(result.sections[0].weightedContribution, 15);
});

test('uses the transparent conceptual rubric and awards partial credit', () => {
  const answers = answerKeysFor('javascript');
  answers.conceptual.k1 = 'This has block scope.';
  const result = evaluateAssessmentMvp({ skillId: 'javascript', answers });
  const conceptual = result.sections.find(({ moduleId }) => moduleId === 'conceptual');
  assert.equal(conceptual.score, 75);
  assert.equal(conceptual.itemResults[0].earned, 1);
  assert.equal(conceptual.itemResults[0].possible, 2);
});

test('supports each canonical skill pack and rejects unsupported or aliased IDs', () => {
  assert.equal(evaluateAssessmentMvp({ skillId: 'python', answers: answerKeysFor('python') }).overallScore, 100);
  assert.throws(() => getAssessmentMvpCatalog('mongodb'), /supported canonical skill/i);
  assert.throws(() => getAssessmentMvpCatalog('JS'), /supported canonical skill/i);
});

test('rejects missing sections, missing answers, invalid choices, and unknown fields', () => {
  const answers = answerKeysFor('javascript');
  assert.throws(() => evaluateAssessmentMvp({ skillId: 'javascript', answers: { ...answers, coding: undefined } }), /complete the AI Coding/i);
  const unanswered = answerKeysFor('javascript'); unanswered.adaptive_quiz.q1 = '';
  assert.throws(() => evaluateAssessmentMvp({ skillId: 'javascript', answers: unanswered }), /answer every item/i);
  const invalid = answerKeysFor('javascript'); invalid.adaptive_quiz.q1 = 'answer';
  assert.throws(() => evaluateAssessmentMvp({ skillId: 'javascript', answers: invalid }), /valid option/i);
  const unknown = answerKeysFor('javascript'); unknown.extra = {};
  assert.throws(() => evaluateAssessmentMvp({ skillId: 'javascript', answers: unknown }), /unknown assessment section/i);
});

test('catalog never exposes the objective answer key', () => {
  const serialized = JSON.stringify(getAssessmentMvpCatalog('javascript'));
  assert.doesNotMatch(serialized, /correct/);
});
