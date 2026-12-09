import Assessment from '../models/Assessment.js';
import AppError from '../utils/AppError.js';
import { generateGeminiText } from './geminiClient.js';
import { requestVerifiedScoreAggregation } from './verifiedSkillService.js';
import AssessmentCycle from '../models/AssessmentCycle.js';
import crypto from 'node:crypto';

const modules = ['coding', 'prediction', 'conceptual', 'adaptive-quiz'];
const difficulties = ['Easy', 'Medium', 'Hard'];
const predictionKinds = ['Fundamental', 'Conceptual', 'Practical', 'Analytical', 'Scenario-based'];

const parseJson = (text) => {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(cleaned); } catch { throw new AppError('Assessment content could not be validated. Please retry.', 502); }
};

export const validateConceptualAnswer = (value) => {
  const answer = String(value ?? '').trim();
  const tokens = answer.match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) || [];
  const alphanumeric = (answer.match(/[\p{L}\p{N}]/gu) || []).length;
  const repeatedOnly = /^([\p{L}\p{N}])\1*$/u.test(answer.replace(/\s+/g, ''));
  if (answer.length < 40 || alphanumeric < 30 || tokens.length < 6 || repeatedOnly) throw new AppError('Provide a substantive written response before submitting.', 400);
  return answer.slice(0, 8000);
};

export const generateAssessmentContent = async ({ module, skill, language, difficulty, count, questionType, quizContext = {} }, generate = generateGeminiText) => {
  const prompt = module === 'coding'
    ? `Create ${count} original ${difficulty} ${language} programming assessment problem(s) for ${skill}. Return JSON {"questions":[{"title":"","statement":"","input":"","output":"","constraints":[""],"samples":[{"input":"","output":""}],"starterCode":"","hiddenTests":[{"input":"","output":""}]}]}. Include at least 3 meaningful hidden tests. The solution must read stdin and print stdout. Do not put hidden test outputs in visible text.`
    : module === 'prediction'
      ? `Create ${count} concise ${difficulty} ${language} code-tracing and code-modification tasks for ${skill}. Return JSON {"questions":[{"title":"","originalCode":"","originalOutput":"","modifiedCode":"","modifiedOutput":"","modificationTask":"","changeExplanation":""}]}. Both code snippets must be valid, deterministic, self-contained programs; modifiedCode must preserve originalCode with a clear, meaningful change described in modificationTask and changeExplanation, and produce a different deterministic output. Outputs must exactly match execution.`
      : module === 'adaptive-quiz'
        ? `Create exactly ${count} original multiple-choice question about ${skill} at ${difficulty} difficulty. It is question ${quizContext.questionNumber || 1} in an adaptive assessment. Avoid these prior topics/questions: ${JSON.stringify(quizContext.prior || [])}. Return JSON {"questions":[{"title":"","prompt":"","difficulty":"${difficulty}","options":["","","",""],"correctAnswer":0,"explanation":""}]}. Each question must have exactly four options, a zero-based correctAnswer, and one unambiguous answer. Do not include answer-key commentary in the prompt.`
        : `Create ${count} ${difficulty} ${questionType || 'Conceptual'} assessment questions specifically about ${skill}. Return JSON {"questions":[{"title":"","prompt":"","rubric":[""],"keyConcepts":[""]}]}.`;
  const data = parseJson(await generate(prompt, { responseMimeType: 'application/json', temperature: 0.35, maxOutputTokens: 7000 }));
  if (!Array.isArray(data.questions) || data.questions.length !== count) throw new AppError('The AI generated an incomplete assessment. Please retry.', 502);
  return data.questions.map((q) => {
    if (module === 'coding' && (!q.title || !q.statement || !Array.isArray(q.hiddenTests) || q.hiddenTests.length < 3)) throw new AppError('Generated coding problem failed validation. Please retry.', 502);
    if (module === 'prediction' && (!q.originalCode || !q.modifiedCode || !q.originalOutput || !q.modifiedOutput || q.originalCode === q.modifiedCode)) throw new AppError('Generated code prediction task failed validation. Please retry.', 502);
    if (module === 'prediction' && !q.modificationTask) q.modificationTask = q.changeExplanation || 'Modify the program to implement the requested behavior change and produce the updated output.';
    if (module === 'conceptual' && (!q.prompt || !Array.isArray(q.rubric))) throw new AppError('Generated conceptual question failed validation. Please retry.', 502);
    if (module === 'adaptive-quiz' && (!q.prompt || !Array.isArray(q.options) || q.options.length !== 4 || !Number.isInteger(q.correctAnswer) || q.correctAnswer < 0 || q.correctAnswer > 3 || !difficulties.includes(q.difficulty))) throw new AppError('Generated quiz question failed validation. Please retry.', 502);
    return q;
  });
};

const execute = async (sourceCode, language, input = '') => {
  const endpoint = process.env.JUDGE0_URL;
  if (!endpoint) throw new AppError('Secure code execution is not configured. Set JUDGE0_URL to enable coding assessments.', 503);
  const ids = { C: 50, 'C++': 54, Java: 62, Python: 71, JavaScript: 63 };
  const languageId = ids[language];
  if (!languageId) throw new AppError('This language is not enabled for secure execution.', 400);
  const headers = { 'Content-Type': 'application/json', ...(process.env.JUDGE0_API_KEY ? { 'X-Auth-Token': process.env.JUDGE0_API_KEY } : {}) };
  const response = await fetch(`${endpoint.replace(/\/$/, '')}/submissions?base64_encoded=true&wait=true`, { method: 'POST', headers, signal: AbortSignal.timeout(15000), body: JSON.stringify({ source_code: Buffer.from(sourceCode).toString('base64'), stdin: Buffer.from(input).toString('base64'), language_id: languageId, cpu_time_limit: 3, wall_time_limit: 5, memory_limit: 128000, max_file_size: 1024 }) });
  if (!response.ok) throw new AppError('The secure execution service is unavailable.', 503);
  const result = await response.json();
  const decode = (v) => v ? Buffer.from(v, 'base64').toString('utf8') : '';
  return { stdout: decode(result.stdout).slice(0, 10000).trimEnd(), stderr: decode(result.stderr).slice(0, 10000), status: result.status?.description, time: result.time, memory: result.memory };
};

export const startAssessment = async (userId, body) => {
  const { module, skill, language = '', difficulty, count = 5, durationMinutes = 30, questionType = '', startNewCycle = false } = body;
  if (!modules.includes(module) || typeof skill !== 'string' || !skill.trim() || skill.length > 80 || !difficulties.includes(difficulty) || !Number.isInteger(count) || count < 1 || count > 20 || !Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 180) throw new AppError('Provide valid assessment settings.', 400);
  if (module === 'prediction' && count !== 1) throw new AppError('Code prediction sessions currently support one task at a time.', 400);
  if (['coding', 'prediction'].includes(module) && !['C', 'C++', 'Java', 'Python', 'JavaScript'].includes(language)) throw new AppError('Choose a supported programming language.', 400);
  if (module === 'conceptual' && questionType && !predictionKinds.includes(questionType)) throw new AppError('Choose a valid question type.', 400);
  if (typeof startNewCycle !== 'boolean') throw new AppError('Provide valid assessment settings.', 400);
  const normalizedSkill = skill.trim().toLowerCase().replace(/\s+/g, ' ');
  if (startNewCycle) {
    // An explicit retry abandons the incomplete set; its attempts remain immutable history.
    await AssessmentCycle.updateOne({ owner: userId, normalizedSkill, status: 'collecting' }, { $set: { status: 'abandoned' } });
  }
  let cycle = !startNewCycle && await AssessmentCycle.findOne({ owner: userId, normalizedSkill, status: 'collecting' });
  if (!cycle) {
    try { cycle = await AssessmentCycle.create({ owner: userId, skill: skill.trim(), normalizedSkill }); }
    catch (error) {
      if (error?.code !== 11000) throw error;
      cycle = await AssessmentCycle.findOne({ owner: userId, normalizedSkill, status: 'collecting' });
    }
  }
  const existingComponent = await Assessment.exists({ cycleId: cycle._id, module });
  if (existingComponent) throw new AppError('This module already has an immutable attempt in the current cycle. Start a new cycle to retry it.', 409);
  // Adaptive quizzes intentionally create only their first question.  Subsequent
  // questions are selected after an atomically persisted server-side response.
  const questions = await generateAssessmentContent({ module, skill: skill.trim(), language, difficulty, count: module === 'adaptive-quiz' ? 1 : count, questionType });
  if (module === 'prediction') {
    const task = questions[0];
    const [originalRun, modifiedRun] = await Promise.all([execute(task.originalCode, language), execute(task.modifiedCode, language)]);
    if (originalRun.status !== 'Accepted' || modifiedRun.status !== 'Accepted' || originalRun.stdout === modifiedRun.stdout) throw new AppError('Generated code prediction did not pass execution validation. Please generate another task.', 502);
    task.originalOutput = originalRun.stdout;
    task.modifiedOutput = modifiedRun.stdout;
  }
  const now = new Date();
  const normalizedLanguage = ['conceptual', 'adaptive-quiz'].includes(module) ? '' : language;
  try {
    return await Assessment.create({ owner: userId, cycleId: cycle._id, module, skill: skill.trim(), normalizedSkill, language: normalizedLanguage, difficulty, questionType, questionCount: count, durationMinutes, startedAt: now, expiresAt: new Date(now.getTime() + durationMinutes * 60000), questions, adaptive: module === 'adaptive-quiz' ? { currentQuestionIndex: 0, currentDifficulty: difficulty, state: 'awaiting_answer', topicsCovered: [] } : undefined });
  } catch (error) {
    if (error?.code === 11000) throw new AppError('This module already has an immutable attempt in the current cycle. Start a new cycle to retry it.', 409);
    throw error;
  }
};

export const listAssessments = (userId) => Assessment.find({ owner: userId }).sort({ createdAt: -1 }).select('-questions.hiddenTests -questions.originalOutput -questions.modifiedOutput -answers');
export const getAssessment = async (userId, id) => {
  const record = await Assessment.findOne({ _id: id, owner: userId });
  if (!record) throw new AppError('Assessment not found.', 404);
  if (record.status === 'active' && record.expiresAt <= new Date()) { record.status = 'expired'; await record.save(); }
  return record;
};

export const nextDifficultyFor = (current, correct) => {
  const index = difficulties.indexOf(current);
  return difficulties[Math.max(0, Math.min(difficulties.length - 1, index + (correct ? 1 : -1)))];
};
const quizLeaseMs = 60_000;
const quizProgress = (assessment) => ({
  currentQuestionIndex: assessment.adaptive?.currentQuestionIndex ?? 0,
  difficulty: assessment.adaptive?.currentDifficulty || assessment.difficulty,
  remainingQuestionCount: Math.max(0, assessment.questionCount - (assessment.questions?.length || 0)),
  state: assessment.adaptive?.state || 'awaiting_answer'
});

export const answerAdaptiveQuizQuestion = async (userId, id, payload = {}) => {
  const selectedOption = payload.selectedOption;
  const questionIndex = payload.questionIndex;
  if (!Number.isInteger(selectedOption) || selectedOption < 0 || selectedOption > 3 || !Number.isInteger(questionIndex)) throw new AppError('Select a valid answer for the current quiz question.', 400);
  const token = crypto.randomUUID(); const now = new Date();
  const claimed = await Assessment.findOneAndUpdate(
    { _id: id, owner: userId, module: 'adaptive-quiz', status: 'active', expiresAt: { $gt: now }, 'adaptive.currentQuestionIndex': questionIndex, $or: [{ 'adaptive.state': 'awaiting_answer' }, { 'adaptive.state': 'generating', 'adaptive.operationKind': 'answer', 'adaptive.leaseExpiresAt': { $lte: now } }] },
    { $set: { 'adaptive.state': 'generating', 'adaptive.operationKind': 'answer', 'adaptive.operationToken': token, 'adaptive.leaseExpiresAt': new Date(now.getTime() + quizLeaseMs) } },
    { new: false }
  );
  if (!claimed) throw new AppError('This quiz answer is no longer available or was already submitted.', 409);
  const question = claimed.questions[questionIndex];
  if (!question) throw new AppError('The requested quiz question is unavailable.', 409);
  const correct = selectedOption === question.correctAnswer;
  const nextDifficulty = nextDifficultyFor(question.difficulty, correct);
  const updated = await Assessment.findOneAndUpdate(
    { _id: id, owner: userId, 'adaptive.state': 'generating', 'adaptive.operationToken': token },
    { $set: { [`answers.${questionIndex}`]: { selectedOption, correct, questionDifficulty: question.difficulty, nextDifficulty }, 'adaptive.state': 'awaiting_next', 'adaptive.currentDifficulty': nextDifficulty, 'adaptive.leaseExpiresAt': null, 'adaptive.operationToken': '', 'adaptive.operationKind': '' } },
    { new: true }
  );
  if (!updated) throw new AppError('Quiz progress changed concurrently. Reload the assessment.', 409);
  return { progress: quizProgress(updated), completed: false };
};

const completeAdaptiveQuiz = async (assessment, token) => {
  const answers = assessment.answers || [];
  const score = Math.round((answers.filter(answer => answer?.correct).length / assessment.questionCount) * 100);
  const finished = await Assessment.findOneAndUpdate(
    { _id: assessment._id, owner: assessment.owner, status: 'active', 'adaptive.state': 'generating', 'adaptive.operationToken': token },
    { $set: { status: 'submitted', score, predictionStage: 'complete', report: { attempted: answers.length, correct: answers.filter(answer => answer?.correct).length, partial: 0, accuracy: score, completedAt: new Date() }, 'adaptive.state': 'completed', 'adaptive.operationToken': '', 'adaptive.operationKind': '', 'adaptive.leaseExpiresAt': null } },
    { new: true }
  );
  if (!finished) throw new AppError('Quiz progress changed concurrently. Reload the assessment.', 409);
  let aggregation = { status: 'pending', attempts: 0, verifiedScoreId: null, lastError: '' };
  try { aggregation = await requestVerifiedScoreAggregation(assessment.owner, assessment.cycleId); } catch { /* worker will retry durable cycle state */ }
  return { assessment: finished, aggregation };
};

export const advanceAdaptiveQuiz = async (userId, id) => {
  const token = crypto.randomUUID(); const now = new Date();
  const claimed = await Assessment.findOneAndUpdate(
    { _id: id, owner: userId, module: 'adaptive-quiz', status: 'active', expiresAt: { $gt: now }, $or: [{ 'adaptive.state': 'awaiting_next' }, { 'adaptive.state': 'generating', 'adaptive.operationKind': 'next', 'adaptive.leaseExpiresAt': { $lte: now } }] },
    { $set: { 'adaptive.state': 'generating', 'adaptive.operationKind': 'next', 'adaptive.operationToken': token, 'adaptive.leaseExpiresAt': new Date(now.getTime() + quizLeaseMs) } },
    { new: false }
  );
  if (!claimed) throw new AppError('Answer the current question before requesting the next one.', 409);
  if ((claimed.questions?.length || 0) >= claimed.questionCount) return completeAdaptiveQuiz(claimed, token);
  try {
    const prior = (claimed.questions || []).map((question, index) => ({ title: question.title, difficulty: question.difficulty, correct: Boolean(claimed.answers?.[index]?.correct) }));
    const [question] = await generateAssessmentContent({ module: 'adaptive-quiz', skill: claimed.skill, difficulty: claimed.adaptive?.currentDifficulty || claimed.difficulty, count: 1, quizContext: { questionNumber: claimed.questions.length + 1, prior } });
    const updated = await Assessment.findOneAndUpdate(
      { _id: id, owner: userId, status: 'active', 'adaptive.state': 'generating', 'adaptive.operationToken': token },
      { $push: { questions: question }, $addToSet: { 'adaptive.topicsCovered': question.title || question.prompt.slice(0, 120) }, $set: { 'adaptive.currentQuestionIndex': claimed.questions.length, 'adaptive.currentDifficulty': question.difficulty, 'adaptive.state': 'awaiting_answer', 'adaptive.operationToken': '', 'adaptive.operationKind': '', 'adaptive.leaseExpiresAt': null } },
      { new: true }
    );
    if (!updated) throw new AppError('Quiz progress changed concurrently. Reload the assessment.', 409);
    return { assessment: updated, progress: quizProgress(updated), completed: false };
  } catch (error) {
    await Assessment.updateOne({ _id: id, owner: userId, 'adaptive.state': 'generating', 'adaptive.operationToken': token }, { $set: { 'adaptive.state': 'awaiting_next', 'adaptive.operationToken': '', 'adaptive.operationKind': '', 'adaptive.leaseExpiresAt': null } });
    throw error;
  }
};

export const submitAssessment = async (userId, id, answers) => {
  if (!Array.isArray(answers)) throw new AppError('Submit an answer for every question.', 400);
  const preview = await Assessment.findOne({ _id: id, owner: userId }).select('questions status expiresAt predictionStage module');
  if (!preview) throw new AppError('Assessment not found.', 404);
  if (preview.module === 'adaptive-quiz') throw new AppError('Adaptive quizzes must be completed one question at a time.', 409);
  if (preview.status !== 'active') throw new AppError('This assessment is no longer accepting submissions.', 409);
  if (preview.expiresAt <= new Date()) { preview.status = 'expired'; await preview.save(); throw new AppError('The assessment time has expired.', 409); }
  if (preview.module === 'prediction' && preview.predictionStage !== 'modified') throw new AppError('Complete the original prediction before submitting.', 409);
  if (answers.length !== preview.questions.length) throw new AppError('Submit an answer for every question.', 400);
  const assessment = await Assessment.findOneAndUpdate({ _id: id, owner: userId, status: 'active', expiresAt: { $gt: new Date() } }, { $set: { status: 'submitting' } }, { new: true });
  if (!assessment) {
    const existing = await Assessment.findOne({ _id: id, owner: userId }).select('status expiresAt');
    if (!existing) throw new AppError('Assessment not found.', 404);
    if (existing.status === 'active' && existing.expiresAt <= new Date()) { existing.status = 'expired'; await existing.save(); throw new AppError('The assessment time has expired.', 409); }
    throw new AppError('This assessment is no longer accepting submissions.', 409);
  }
  let persisted = false;
  try {
  const reviewed = [];
  for (let i = 0; i < answers.length; i += 1) {
    const q = assessment.questions[i]; const a = answers[i] || {};
    if (assessment.module === 'coding') {
      if (typeof a.code !== 'string' || a.code.length > 50000) throw new AppError('Code is missing or too large.', 400);
      const results = [];
      for (const test of q.hiddenTests) {
        const run = await execute(a.code, assessment.language, test.input || '');
        results.push({ passed: run.status === 'Accepted' && run.stdout.trim() === String(test.output).trim(), status: run.status, time: run.time, memory: run.memory });
      }
      reviewed.push({ passed: results.filter((r) => r.passed).length, total: results.length, results });
    } else if (assessment.module === 'prediction') {
      const norm = (v) => String(v ?? '').replace(/\r\n/g, '\n').trim();
      const prev = assessment.answers[0] || {};
      const originalPredCorrect = norm(prev.originalPrediction) === norm(q.originalOutput);
      const originalCodeOk = Boolean(prev.originalCodeExecuted);
      const modifiedCodeStr = String(a.modifiedCode || '');
      let modifiedRun = null;
      if (modifiedCodeStr.trim()) {
        modifiedRun = await execute(modifiedCodeStr, assessment.language, '');
      }
      const modifiedCodeRuns = Boolean(modifiedRun && modifiedRun.status === 'Accepted');
      const modifiedOutputMatches = modifiedCodeRuns && norm(modifiedRun.stdout) === norm(q.modifiedOutput);
      const modifiedPredCorrect = norm(a.modifiedPrediction) === norm(q.modifiedOutput) || (modifiedCodeRuns && norm(a.modifiedPrediction) === norm(modifiedRun.stdout));
      const checks = [
        originalPredCorrect ? 1 : 0,
        originalCodeOk ? 1 : 0,
        modifiedOutputMatches ? 1 : (modifiedCodeRuns ? 0.5 : 0),
        modifiedPredCorrect ? 1 : 0
      ];
      const computedScore = checks.reduce((sum, v) => sum + v, 0) / checks.length;
      reviewed.push({
        originalCorrect: originalPredCorrect,
        originalCodeExecuted: originalCodeOk,
        originalCodeMatchesOutput: Boolean(prev.originalCodeMatchesOutput),
        modifiedCorrect: modifiedPredCorrect,
        modifiedCode: modifiedCodeStr,
        modifiedCodeRuns,
        modifiedOutputMatches,
        modifiedExecutionOutput: modifiedRun?.stdout ?? '',
        modifiedExecutionStatus: modifiedRun?.status ?? 'Not executed',
        score: computedScore
      });
    } else if (assessment.module === 'adaptive-quiz') {
      if (!Number.isInteger(a.selectedOption) || a.selectedOption < 0 || a.selectedOption > 3) throw new AppError('Select one answer for every quiz question.', 400);
      const correct = a.selectedOption === q.correctAnswer;
      // The next expected difficulty is recorded from prior server-evaluated answers;
      // this makes the persisted quiz progression auditable without trusting the client.
      const priorCorrect = reviewed.length ? reviewed[reviewed.length - 1].correct : null;
      const nextDifficulty = priorCorrect === true ? 'Hard' : priorCorrect === false ? 'Easy' : assessment.difficulty;
      reviewed.push({ selectedOption: a.selectedOption, correct, questionDifficulty: q.difficulty, nextDifficulty });
    } else {
      const answer = validateConceptualAnswer(a.answer);
      const evaluation = parseJson(await generateGeminiText(`Evaluate this student's response. Return JSON only: {"score":0,"feedback":"","strengths":[""],"misconceptions":[""]}. Score 0-100 based on rubric. Question: ${q.prompt}\nRubric: ${JSON.stringify(q.rubric)}\nKey concepts: ${JSON.stringify(q.keyConcepts)}\nStudent answer: ${answer}`, { responseMimeType: 'application/json', temperature: 0.1, maxOutputTokens: 800 }));
      if (!Number.isFinite(evaluation.score) || evaluation.score < 0 || evaluation.score > 100) throw new AppError('AI evaluation returned an invalid score.', 502);
      reviewed.push({ ...evaluation, answer });
    }
  }
  const scores = reviewed.map((item) => assessment.module === 'coding' ? item.passed / item.total * 100 : assessment.module === 'prediction' ? item.score * 100 : assessment.module === 'adaptive-quiz' ? (item.correct ? 100 : 0) : item.score);
  assessment.answers = reviewed;
  assessment.score = Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length);
  assessment.report = { attempted: reviewed.length, correct: scores.filter((score) => score === 100).length, partial: scores.filter((score) => score > 0 && score < 100).length, accuracy: assessment.score, completedAt: new Date() };
  assessment.status = 'submitted';
  assessment.predictionStage = 'complete';
  await assessment.save();
  persisted = true;
  } catch (error) {
    // Evaluation failed before completion (for example, a transient judge outage):
    // release the atomic submission lock without ever persisting a client score.
    if (!persisted) await Assessment.updateOne({ _id: assessment._id, owner: userId, status: 'submitting' }, { $set: { status: 'active' } });
    throw error;
  }
  // A durable cycle state is updated after persistence. A temporary aggregation
  // failure never rolls back a completed assessment or asks the user to resubmit.
  let aggregation = { status: 'pending', attempts: 0, verifiedScoreId: null, lastError: '' };
  try { aggregation = await requestVerifiedScoreAggregation(userId, assessment.cycleId); } catch { /* retry endpoint can reclaim idle/pending work after a process failure */ }
  return { assessment, aggregation };
};

export const revealPredictionMutation = async (userId, id, payloadOrPrediction) => {
  const assessment = await getAssessment(userId, id);
  if (assessment.module !== 'prediction' || assessment.status !== 'active' || assessment.predictionStage !== 'original') throw new AppError('The original prediction stage is not available.', 409);
  const isObj = typeof payloadOrPrediction === 'object' && payloadOrPrediction !== null;
  const prediction = String(isObj ? (payloadOrPrediction.prediction ?? '') : (payloadOrPrediction ?? '')).trim();
  const userCode = String(isObj ? (payloadOrPrediction.code ?? '') : '');
  if (!prediction || prediction.length > 10000) throw new AppError('Provide a non-empty output prediction.', 400);
  if (!userCode.trim()) throw new AppError('Provide the original source code before continuing.', 400);
  if (userCode.length > 50000) throw new AppError('Code is too large.', 400);
  const question = assessment.questions[0];
  const norm = (v) => String(v ?? '').replace(/\r\n/g, '\n').trim();
  const execution = await execute(userCode, assessment.language, '');
  if (execution.status !== 'Accepted') throw new AppError('The original code must execute successfully before continuing.', 409);
  const codeMatchesOriginal = norm(execution.stdout) === norm(question.originalOutput);
  if (!codeMatchesOriginal) throw new AppError('The executed code must produce the original program output before continuing.', 409);
  const originalCorrect = norm(prediction) === norm(question.originalOutput);
  const originalAnswer = {
    originalPrediction: prediction,
    originalCorrect,
    originalCodeAttempt: userCode,
    originalCodeExecuted: true,
    originalCodeMatchesOutput: codeMatchesOriginal,
    originalExecutionOutput: execution.stdout ?? ''
  };
  const advanced = await Assessment.findOneAndUpdate(
    { _id: id, owner: userId, module: 'prediction', status: 'active', predictionStage: 'original', expiresAt: { $gt: new Date() } },
    { $set: { 'answers.0': originalAnswer, predictionStage: 'modified' } },
    { new: true }
  );
  if (!advanced) throw new AppError('The original prediction stage is no longer available.', 409);
  return {
    modificationTask: question.modificationTask || question.changeExplanation || '',
    originalCorrect,
    codeExecuted: true,
    codeMatchesOriginal
  };
};

export const runCode = async ({ code, language, input = '' }) => {
  if (typeof code !== 'string' || !code.trim() || code.length > 50000 || typeof input !== 'string' || input.length > 10000) throw new AppError('Provide valid code and input.', 400);
  return execute(code, language, input);
};

export const toPublicAssessment = (assessment) => {
  const value = assessment.toObject ? assessment.toObject() : { ...assessment };
  // An active adaptive quiz is strictly sequential: past/future prompts and the
  // persisted answer metadata are not part of the browser contract.
  if (value.module === 'adaptive-quiz' && value.status === 'active') {
    const index = value.adaptive?.currentQuestionIndex ?? 0;
    value.questions = value.questions?.[index] ? [value.questions[index]] : [];
  }
  value.questions = (value.questions || []).map((question) => {
    const safe = { ...question };
    delete safe.hiddenTests;
    delete safe.originalOutput;
    delete safe.modifiedOutput;
    delete safe.modifiedCode;
    delete safe.correctAnswer;
    delete safe.explanation;
    return safe;
  });
  delete value.answers;
  return value;
};
