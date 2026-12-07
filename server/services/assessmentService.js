import Assessment from '../models/Assessment.js';
import AppError from '../utils/AppError.js';
import { generateGeminiText } from './geminiClient.js';

const modules = ['coding', 'prediction', 'conceptual'];
const difficulties = ['Easy', 'Medium', 'Hard'];
const predictionKinds = ['Fundamental', 'Conceptual', 'Practical', 'Analytical', 'Scenario-based'];

const parseJson = (text) => {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(cleaned); } catch { throw new AppError('Assessment content could not be validated. Please retry.', 502); }
};

const generateContent = async ({ module, skill, language, difficulty, count, questionType }) => {
  const prompt = module === 'coding'
    ? `Create ${count} original ${difficulty} ${language} programming assessment problem(s) for ${skill}. Return JSON {"questions":[{"title":"","statement":"","input":"","output":"","constraints":[""],"samples":[{"input":"","output":""}],"starterCode":"","hiddenTests":[{"input":"","output":""}]}]}. Include at least 3 meaningful hidden tests. The solution must read stdin and print stdout. Do not put hidden test outputs in visible text.`
    : module === 'prediction'
      ? `Create ${count} concise ${difficulty} ${language} code-tracing and code-modification tasks for ${skill}. Return JSON {"questions":[{"title":"","originalCode":"","originalOutput":"","modifiedCode":"","modifiedOutput":"","modificationTask":"","changeExplanation":""}]}. Both code snippets must be valid, deterministic, self-contained programs; modifiedCode must preserve originalCode with a clear, meaningful change described in modificationTask and changeExplanation, and produce a different deterministic output. Outputs must exactly match execution.`
      : `Create ${count} ${difficulty} ${questionType || 'Conceptual'} assessment questions specifically about ${skill}. Return JSON {"questions":[{"title":"","prompt":"","rubric":[""],"keyConcepts":[""]}]}.`;
  const data = parseJson(await generateGeminiText(prompt, { responseMimeType: 'application/json', temperature: 0.35, maxOutputTokens: 7000 }));
  if (!Array.isArray(data.questions) || data.questions.length !== count) throw new AppError('The AI generated an incomplete assessment. Please retry.', 502);
  return data.questions.map((q) => {
    if (module === 'coding' && (!q.title || !q.statement || !Array.isArray(q.hiddenTests) || q.hiddenTests.length < 3)) throw new AppError('Generated coding problem failed validation. Please retry.', 502);
    if (module === 'prediction' && (!q.originalCode || !q.modifiedCode || !q.originalOutput || !q.modifiedOutput || q.originalCode === q.modifiedCode)) throw new AppError('Generated code prediction task failed validation. Please retry.', 502);
    if (module === 'prediction' && !q.modificationTask) q.modificationTask = q.changeExplanation || 'Modify the program to implement the requested behavior change and produce the updated output.';
    if (module === 'conceptual' && (!q.prompt || !Array.isArray(q.rubric))) throw new AppError('Generated conceptual question failed validation. Please retry.', 502);
    return q;
  });
};

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const runCommand = (cmd, args, options = {}) => {
  const start = process.hrtime.bigint();
  const res = spawnSync(cmd, args, { encoding: 'utf8', timeout: 5000, maxBuffer: 1024 * 1024, ...options });
  const elapsedSec = (Number(process.hrtime.bigint() - start) / 1e9).toFixed(3);
  return { ...res, elapsedSec };
};

const executeLocal = (sourceCode, language, input = '') => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mentorx-run-'));
  try {
    if (language === 'Python') {
      const file = path.join(tempDir, 'main.py');
      fs.writeFileSync(file, sourceCode, 'utf8');
      for (const pyCmd of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
        const res = runCommand(pyCmd, [file], { input });
        if (res.error?.code === 'ENOENT') continue;
        if (res.error?.code === 'ETIMEDOUT') return { stdout: '', stderr: 'Time Limit Exceeded', status: 'Time Limit Exceeded', time: res.elapsedSec, memory: 0 };
        if (res.error) throw new AppError(`Local Python runner error: ${res.error.message}`, 500);
        return { stdout: (res.stdout || '').trimEnd(), stderr: res.stderr || '', status: res.status === 0 ? 'Accepted' : 'Runtime Error', time: res.elapsedSec, memory: 0 };
      }
      throw new AppError('Python is not installed on this machine.', 503);
    }

    if (language === 'JavaScript') {
      const file = path.join(tempDir, 'main.js');
      fs.writeFileSync(file, sourceCode, 'utf8');
      const res = runCommand(process.execPath, [file], { input });
      if (res.error?.code === 'ETIMEDOUT') return { stdout: '', stderr: 'Time Limit Exceeded', status: 'Time Limit Exceeded', time: res.elapsedSec, memory: 0 };
      if (res.error) throw new AppError(`Local Node runner error: ${res.error.message}`, 500);
      return { stdout: (res.stdout || '').trimEnd(), stderr: res.stderr || '', status: res.status === 0 ? 'Accepted' : 'Runtime Error', time: res.elapsedSec, memory: 0 };
    }

    if (language === 'C' || language === 'C++') {
      const isCpp = language === 'C++';
      const src = path.join(tempDir, isCpp ? 'main.cpp' : 'main.c');
      const bin = path.join(tempDir, process.platform === 'win32' ? 'main.exe' : 'main');
      fs.writeFileSync(src, sourceCode, 'utf8');
      const compiler = isCpp ? 'g++' : 'gcc';
      const compile = runCommand(compiler, [src, '-O2', '-o', bin]);
      if (compile.error?.code === 'ENOENT') throw new AppError(`${compiler} is not installed on this machine.`, 503);
      if (compile.status !== 0) return { stdout: '', stderr: compile.stderr || 'Compilation Error', status: 'Compilation Error', time: compile.elapsedSec, memory: 0 };
      const res = runCommand(bin, [], { input });
      if (res.error?.code === 'ETIMEDOUT') return { stdout: '', stderr: 'Time Limit Exceeded', status: 'Time Limit Exceeded', time: res.elapsedSec, memory: 0 };
      return { stdout: (res.stdout || '').trimEnd(), stderr: res.stderr || '', status: res.status === 0 ? 'Accepted' : 'Runtime Error', time: res.elapsedSec, memory: 0 };
    }

    if (language === 'Java') {
      const src = path.join(tempDir, 'Main.java');
      fs.writeFileSync(src, sourceCode, 'utf8');
      const compile = runCommand('javac', [src]);
      if (compile.error?.code === 'ENOENT') throw new AppError('Java JDK (javac) is not installed on this machine.', 503);
      if (compile.status !== 0) return { stdout: '', stderr: compile.stderr || 'Compilation Error', status: 'Compilation Error', time: compile.elapsedSec, memory: 0 };
      const res = runCommand('java', ['-cp', tempDir, 'Main'], { input });
      if (res.error?.code === 'ETIMEDOUT') return { stdout: '', stderr: 'Time Limit Exceeded', status: 'Time Limit Exceeded', time: res.elapsedSec, memory: 0 };
      return { stdout: (res.stdout || '').trimEnd(), stderr: res.stderr || '', status: res.status === 0 ? 'Accepted' : 'Runtime Error', time: res.elapsedSec, memory: 0 };
    }

    throw new AppError('This language is not enabled for local execution.', 400);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
};

const execute = async (sourceCode, language, input = '') => {
  const endpoint = process.env.JUDGE0_URL;
  if (!endpoint) {
    return executeLocal(sourceCode, language, input);
  }
  const ids = { C: 50, 'C++': 54, Java: 62, Python: 71, JavaScript: 63 };
  const languageId = ids[language];
  if (!languageId) throw new AppError('This language is not enabled for secure execution.', 400);
  const headers = { 'Content-Type': 'application/json', ...(process.env.JUDGE0_API_KEY ? { 'X-Auth-Token': process.env.JUDGE0_API_KEY } : {}) };
  const response = await fetch(`${endpoint.replace(/\/$/, '')}/submissions?base64_encoded=true&wait=true`, { method: 'POST', headers, signal: AbortSignal.timeout(15000), body: JSON.stringify({ source_code: Buffer.from(sourceCode).toString('base64'), stdin: Buffer.from(input).toString('base64'), language_id: languageId, cpu_time_limit: 3, memory_limit: 128000 }) });
  if (!response.ok) throw new AppError('The secure execution service is unavailable.', 503);
  const result = await response.json();
  const decode = (v) => v ? Buffer.from(v, 'base64').toString('utf8') : '';
  return { stdout: decode(result.stdout).trimEnd(), stderr: decode(result.stderr), status: result.status?.description, time: result.time, memory: result.memory };
};

export const startAssessment = async (userId, body) => {
  const { module, skill, language = '', difficulty, count = 5, durationMinutes = 30, questionType = '' } = body;
  if (!modules.includes(module) || typeof skill !== 'string' || !skill.trim() || skill.length > 80 || !difficulties.includes(difficulty) || !Number.isInteger(count) || count < 1 || count > 20 || !Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 180) throw new AppError('Provide valid assessment settings.', 400);
  if (module === 'prediction' && count !== 1) throw new AppError('Code prediction sessions currently support one task at a time.', 400);
  if (module !== 'conceptual' && !['C', 'C++', 'Java', 'Python', 'JavaScript'].includes(language)) throw new AppError('Choose a supported programming language.', 400);
  if (module === 'conceptual' && questionType && !predictionKinds.includes(questionType)) throw new AppError('Choose a valid question type.', 400);
  const questions = await generateContent({ module, skill: skill.trim(), language, difficulty, count, questionType });
  if (module === 'prediction') {
    const task = questions[0];
    const [originalRun, modifiedRun] = await Promise.all([execute(task.originalCode, language), execute(task.modifiedCode, language)]);
    if (originalRun.status !== 'Accepted' || modifiedRun.status !== 'Accepted' || originalRun.stdout === modifiedRun.stdout) throw new AppError('Generated code prediction did not pass execution validation. Please generate another task.', 502);
    task.originalOutput = originalRun.stdout;
    task.modifiedOutput = modifiedRun.stdout;
  }
  const now = new Date();
  const normalizedLanguage = module === 'conceptual' ? '' : language;
  const assessment = await Assessment.create({ owner: userId, module, skill: skill.trim(), language: normalizedLanguage, difficulty, questionType, durationMinutes, startedAt: now, expiresAt: new Date(now.getTime() + durationMinutes * 60000), questions });
  return assessment;
};

export const listAssessments = (userId) => Assessment.find({ owner: userId }).sort({ createdAt: -1 }).select('-questions.hiddenTests -questions.originalOutput -questions.modifiedOutput -answers');
export const getAssessment = async (userId, id) => {
  const record = await Assessment.findOne({ _id: id, owner: userId });
  if (!record) throw new AppError('Assessment not found.', 404);
  if (record.status === 'active' && record.expiresAt <= new Date()) { record.status = 'expired'; await record.save(); }
  return record;
};

export const submitAssessment = async (userId, id, answers) => {
  const assessment = await getAssessment(userId, id);
  if (assessment.status !== 'active') throw new AppError('This assessment is no longer accepting submissions.', 409);
  if (assessment.module === 'prediction' && assessment.predictionStage !== 'modified') throw new AppError('Complete the original prediction before submitting.', 409);
  if (!Array.isArray(answers) || answers.length !== assessment.questions.length) throw new AppError('Submit an answer for every question.', 400);
  if (assessment.expiresAt <= new Date()) { assessment.status = 'expired'; await assessment.save(); throw new AppError('The assessment time has expired.', 409); }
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
    } else {
      const answer = String(a.answer || '').slice(0, 8000);
      const evaluation = parseJson(await generateGeminiText(`Evaluate this student's response. Return JSON only: {"score":0,"feedback":"","strengths":[""],"misconceptions":[""]}. Score 0-100 based on rubric. Question: ${q.prompt}\nRubric: ${JSON.stringify(q.rubric)}\nKey concepts: ${JSON.stringify(q.keyConcepts)}\nStudent answer: ${answer}`, { responseMimeType: 'application/json', temperature: 0.1, maxOutputTokens: 800 }));
      if (!Number.isFinite(evaluation.score) || evaluation.score < 0 || evaluation.score > 100) throw new AppError('AI evaluation returned an invalid score.', 502);
      reviewed.push({ ...evaluation, answer });
    }
  }
  const scores = reviewed.map((item) => assessment.module === 'coding' ? item.passed / item.total * 100 : assessment.module === 'prediction' ? item.score * 100 : item.score);
  assessment.answers = reviewed;
  assessment.score = Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length);
  assessment.report = { attempted: reviewed.length, correct: scores.filter((score) => score === 100).length, partial: scores.filter((score) => score > 0 && score < 100).length, accuracy: assessment.score, completedAt: new Date() };
  assessment.status = 'submitted';
  assessment.predictionStage = 'complete';
  await assessment.save();
  return assessment;
};

export const revealPredictionMutation = async (userId, id, payloadOrPrediction) => {
  const assessment = await getAssessment(userId, id);
  if (assessment.module !== 'prediction' || assessment.status !== 'active' || assessment.predictionStage !== 'original') throw new AppError('The original prediction stage is not available.', 409);
  const isObj = typeof payloadOrPrediction === 'object' && payloadOrPrediction !== null;
  const prediction = String(isObj ? (payloadOrPrediction.prediction ?? '') : (payloadOrPrediction ?? ''));
  const userCode = String(isObj ? (payloadOrPrediction.code ?? '') : '');
  const execution = isObj ? (payloadOrPrediction.execution ?? null) : null;
  if (prediction.length > 10000) throw new AppError('Provide a valid output prediction.', 400);
  if (userCode.length > 50000) throw new AppError('Code is too large.', 400);
  const question = assessment.questions[0];
  const norm = (v) => String(v ?? '').replace(/\r\n/g, '\n').trim();
  const originalCorrect = norm(prediction) === norm(question.originalOutput);
  const codeExecuted = Boolean(execution && execution.status === 'Accepted');
  const codeMatchesOriginal = codeExecuted && norm(execution.stdout) === norm(question.originalOutput);
  assessment.answers[0] = {
    originalPrediction: prediction,
    originalCorrect,
    originalCodeAttempt: userCode,
    originalCodeExecuted: codeExecuted,
    originalCodeMatchesOutput: codeMatchesOriginal,
    originalExecutionOutput: execution?.stdout ?? ''
  };
  assessment.predictionStage = 'modified';
  await assessment.save();
  return {
    modifiedCode: question.modifiedCode,
    modificationTask: question.modificationTask || question.changeExplanation || '',
    originalCorrect,
    codeExecuted,
    codeMatchesOriginal
  };
};

export const runCode = async ({ code, language, input = '' }) => {
  if (typeof code !== 'string' || !code.trim() || code.length > 50000 || typeof input !== 'string' || input.length > 10000) throw new AppError('Provide valid code and input.', 400);
  return execute(code, language, input);
};

export const toPublicAssessment = (assessment) => {
  const value = assessment.toObject ? assessment.toObject() : { ...assessment };
  value.questions = (value.questions || []).map((question) => {
    const safe = { ...question };
    delete safe.hiddenTests;
    delete safe.originalOutput;
    delete safe.modifiedOutput;
    if (value.module === 'prediction' && value.predictionStage === 'original' && value.status === 'active') delete safe.modifiedCode;
    return safe;
  });
  return value;
};
