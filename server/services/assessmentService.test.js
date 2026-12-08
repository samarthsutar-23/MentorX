import test from 'node:test';
import assert from 'node:assert/strict';
import Assessment from '../models/Assessment.js';
import { answerAdaptiveQuizQuestion, generateAssessmentContent, nextDifficultyFor, revealPredictionMutation, toPublicAssessment, validateConceptualAnswer } from './assessmentService.js';

const owner = '507f1f77bcf86cd799439011';
const assessmentId = '507f191e810c19729de860ea';
const future = () => new Date(Date.now() + 60_000);
const baseAssessment = (overrides = {}) => ({
  _id: assessmentId,
  owner,
  module: 'prediction',
  status: 'active',
  predictionStage: 'original',
  expiresAt: future(),
  answers: [],
  language: 'JavaScript',
  questions: [{ originalOutput: 'original output', modifiedOutput: 'changed output', modifiedCode: 'secret reference solution', modificationTask: 'Change the emitted text.' }],
  ...overrides
});

const judgeResult = (status = 'Accepted', stdout = 'original output') => ({
  ok: true,
  json: async () => ({
    stdout: Buffer.from(stdout).toString('base64'), stderr: '', status: { description: status }, time: '0.01', memory: 1000
  })
});

const installAssessmentMock = (record, { advanced = record } = {}) => {
  const originalFindOne = Assessment.findOne;
  const originalFindOneAndUpdate = Assessment.findOneAndUpdate;
  let updateCall;
  Assessment.findOne = async () => record;
  Assessment.findOneAndUpdate = async (...args) => { updateCall = args; return advanced; };
  return {
    updateCall: () => updateCall,
    restore: () => { Assessment.findOne = originalFindOne; Assessment.findOneAndUpdate = originalFindOneAndUpdate; }
  };
};

const withJudge = async (result, fn) => {
  const originalUrl = process.env.JUDGE0_URL;
  const originalFetch = global.fetch;
  process.env.JUDGE0_URL = 'https://judge.example';
  global.fetch = async () => result;
  try { return await fn(); } finally { process.env.JUDGE0_URL = originalUrl; global.fetch = originalFetch; }
};

test('prediction reveal rejects an empty prediction', async () => {
  const mock = installAssessmentMock(baseAssessment());
  try { await assert.rejects(() => revealPredictionMutation(owner, assessmentId, { prediction: ' ', code: 'console.log(1)' }), { statusCode: 400 }); }
  finally { mock.restore(); }
});

test('prediction reveal rejects empty original source code', async () => {
  const mock = installAssessmentMock(baseAssessment());
  try { await assert.rejects(() => revealPredictionMutation(owner, assessmentId, { prediction: 'original output', code: '' }), { statusCode: 400 }); }
  finally { mock.restore(); }
});

test('prediction reveal rejects code whose successful execution does not match the original output', async () => {
  const mock = installAssessmentMock(baseAssessment());
  try {
    await withJudge(judgeResult('Accepted', 'different output'), async () => {
      await assert.rejects(() => revealPredictionMutation(owner, assessmentId, { prediction: 'original output', code: 'console.log("different")' }), { statusCode: 409 });
    });
    assert.equal(mock.updateCall(), undefined);
  } finally { mock.restore(); }
});

test('failed original execution prevents prediction progression', async () => {
  const mock = installAssessmentMock(baseAssessment());
  try {
    await withJudge(judgeResult('Runtime Error', ''), async () => {
      await assert.rejects(() => revealPredictionMutation(owner, assessmentId, { prediction: 'original output', code: 'throw Error()' }), { statusCode: 409 });
    });
    assert.equal(mock.updateCall(), undefined);
  } finally { mock.restore(); }
});

test('reference modified code is absent from reveal and public assessment responses', async () => {
  const record = baseAssessment(); const mock = installAssessmentMock(record);
  try {
    const result = await withJudge(judgeResult(), () => revealPredictionMutation(owner, assessmentId, { prediction: 'original output', code: 'console.log("original output")' }));
    assert.equal(Object.hasOwn(result, 'modifiedCode'), false);
    const publicAssessment = toPublicAssessment({ ...record, predictionStage: 'modified', toObject() { return { ...this }; } });
    assert.equal(Object.hasOwn(publicAssessment.questions[0], 'modifiedCode'), false);
  } finally { mock.restore(); }
});

test('a user cannot reveal another users assessment', async () => {
  const mock = installAssessmentMock(null);
  try { await assert.rejects(() => revealPredictionMutation('507f1f77bcf86cd799439012', assessmentId, { prediction: 'x', code: 'x' }), { statusCode: 404 }); }
  finally { mock.restore(); }
});

test('repeated prediction reveal attempts cannot advance an assessment twice', async () => {
  const mock = installAssessmentMock(baseAssessment({ predictionStage: 'modified' }));
  try { await assert.rejects(() => revealPredictionMutation(owner, assessmentId, { prediction: 'original output', code: 'console.log(1)' }), { statusCode: 409 }); }
  finally { mock.restore(); }
});

test('expired prediction assessments cannot advance', async () => {
  const record = baseAssessment({ expiresAt: new Date(Date.now() - 1000), save: async () => {} }); const mock = installAssessmentMock(record);
  try { await assert.rejects(() => revealPredictionMutation(owner, assessmentId, { prediction: 'original output', code: 'console.log(1)' }), { statusCode: 409 }); }
  finally { mock.restore(); }
});

test('valid prediction workflow stores trusted original execution and advances once', async () => {
  const record = baseAssessment(); const mock = installAssessmentMock(record);
  try {
    const result = await withJudge(judgeResult(), () => revealPredictionMutation(owner, assessmentId, { prediction: 'original output', code: 'console.log("original output")' }));
    assert.equal(result.originalCorrect, true);
    assert.equal(result.codeExecuted, true);
    assert.equal(result.codeMatchesOriginal, true);
    const [filter, update] = mock.updateCall();
    assert.equal(filter.predictionStage, 'original');
    assert.equal(update.$set['answers.0'].originalCodeExecuted, true);
  } finally { mock.restore(); }
});

test('client-submitted execution results cannot manipulate reveal outcome', async () => {
  const mock = installAssessmentMock(baseAssessment());
  try {
    await withJudge(judgeResult('Runtime Error', ''), async () => {
      await assert.rejects(() => revealPredictionMutation(owner, assessmentId, {
        prediction: 'original output', code: 'throw Error()', execution: { status: 'Accepted', stdout: 'original output' }
      }), { statusCode: 409 });
    });
  } finally { mock.restore(); }
});

test('conceptual answers reject empty, whitespace-only, and too-short content', () => {
  for (const answer of ['', '   \n\t ', 'short response', 'a'.repeat(100)]) {
    assert.throws(() => validateConceptualAnswer(answer), { statusCode: 400 });
  }
});

test('conceptual answers accept substantive free-form responses without keyword matching', () => {
  const answer = 'I would compare the trade-offs, explain the design decision, and validate the result with a concrete example.';
  assert.equal(validateConceptualAnswer(answer), answer);
});

test('adaptive difficulty rises after a correct answer and falls after an incorrect answer', () => {
  assert.equal(nextDifficultyFor('Easy', true), 'Medium');
  assert.equal(nextDifficultyFor('Medium', true), 'Hard');
  assert.equal(nextDifficultyFor('Hard', false), 'Medium');
  assert.equal(nextDifficultyFor('Easy', false), 'Easy');
});

test('public adaptive quiz payload contains only the current question and never an answer key', () => {
  const assessment = {
    module: 'adaptive-quiz', status: 'active', questionCount: 3,
    adaptive: { currentQuestionIndex: 1, currentDifficulty: 'Medium' }, answers: [{ correct: true }],
    questions: [
      { title: 'old', options: ['a', 'b', 'c', 'd'], correctAnswer: 1, explanation: 'secret' },
      { title: 'current', options: ['a', 'b', 'c', 'd'], correctAnswer: 2, explanation: 'secret' },
    ], toObject() { return { ...this }; }
  };
  const value = toPublicAssessment(assessment);
  assert.equal(value.questions.length, 1);
  assert.equal(value.questions[0].title, 'current');
  assert.equal(Object.hasOwn(value.questions[0], 'correctAnswer'), false);
  assert.equal(Object.hasOwn(value.questions[0], 'explanation'), false);
  assert.equal(Object.hasOwn(value, 'answers'), false);
});

test('adaptive answer uses a compare-and-set claim so duplicate submissions cannot be scored twice', async () => {
  const quiz = {
    _id: assessmentId, owner, module: 'adaptive-quiz', status: 'active', expiresAt: future(), questionCount: 2,
    questions: [{ title: 'q1', difficulty: 'Easy', options: ['a', 'b', 'c', 'd'], correctAnswer: 1 }], answers: [],
    adaptive: { currentQuestionIndex: 0, state: 'awaiting_answer', currentDifficulty: 'Easy' }
  };
  const original = Assessment.findOneAndUpdate; let calls = 0;
  Assessment.findOneAndUpdate = async (filter, update) => {
    calls += 1;
    if (calls === 1) return quiz;
    if (calls === 2) return { ...quiz, answers: [{ selectedOption: 1, correct: true }], adaptive: { ...quiz.adaptive, state: 'awaiting_next', currentDifficulty: 'Medium' } };
    return null;
  };
  try {
    const first = await answerAdaptiveQuizQuestion(owner, assessmentId, { selectedOption: 1, questionIndex: 0 });
    assert.equal(Object.hasOwn(first, 'correct'), false);
    await assert.rejects(() => answerAdaptiveQuizQuestion(owner, assessmentId, { selectedOption: 1, questionIndex: 0 }), { statusCode: 409 });
    assert.equal(calls, 3);
  } finally { Assessment.findOneAndUpdate = original; }
});

test('all assessment modules validate structured Gemini generation before persistence', async () => {
  const fixtures = {
    'adaptive-quiz': { questions: [{ title: 'Quiz', prompt: 'Question?', difficulty: 'Easy', options: ['a', 'b', 'c', 'd'], correctAnswer: 0, explanation: 'server only' }] },
    coding: { questions: [{ title: 'Code', statement: 'Solve it', input: 'x', output: 'y', constraints: [], samples: [], starterCode: '', hiddenTests: [{ input: '', output: '' }, { input: '1', output: '1' }, { input: '2', output: '2' }] }] },
    prediction: { questions: [{ title: 'Predict', originalCode: 'console.log(1)', originalOutput: '1', modifiedCode: 'console.log(2)', modifiedOutput: '2', modificationTask: 'Change output' }] },
    conceptual: { questions: [{ title: 'Explain', prompt: 'Explain a concept', rubric: ['accuracy'], keyConcepts: ['concept'] }] }
  };
  for (const [module, fixture] of Object.entries(fixtures)) {
    const questions = await generateAssessmentContent({ module, skill: 'JavaScript', language: 'JavaScript', difficulty: 'Easy', count: 1, questionType: 'Conceptual' }, async () => JSON.stringify(fixture));
    assert.equal(questions.length, 1);
  }
});

test('malformed Gemini assessment output is rejected safely', async () => {
  await assert.rejects(() => generateAssessmentContent({ module: 'adaptive-quiz', skill: 'React', difficulty: 'Easy', count: 1 }, async () => '{not json'), { statusCode: 502 });
});
