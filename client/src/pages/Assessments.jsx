import { useEffect, useMemo, useState } from 'react';
import { Award, Braces, CheckCircle2, Clock3, Code2, Lightbulb, ListChecks, Play, RefreshCw, RotateCcw, Send, ShieldCheck, Sparkles } from 'lucide-react';
import api from '../services/api';
import './Assessments.css';

const choices = [
  {
    id: 'coding',
    icon: Code2,
    title: 'Coding assessment',
    badge: 'Problem Solving',
    description: 'Write code from scratch, run sample tests, and pass hidden test cases.'
  },
  {
    id: 'prediction',
    icon: Braces,
    title: 'Code prediction',
    badge: 'Trace & Modify Code',
    description: 'Write and execute the original code, predict its output, then write and run the modified code change yourself.'
  },
  {
    id: 'conceptual',
    icon: Lightbulb,
    title: 'Conceptual understanding',
    badge: 'Written Explanations',
    description: 'Explain core concepts, apply them to scenarios, and get structured feedback.'
  },
  {
    id: 'adaptive-quiz',
    icon: ListChecks,
    title: 'Adaptive quiz',
    badge: 'AI MCQs',
    description: 'Answer skill-focused multiple-choice questions with difficulty tracked as you progress.'
  }
];
const languages = ['Python', 'JavaScript', 'Java', 'C', 'C++'];

const inferLanguageFromSkill = (skillText) => {
  const s = skillText.trim().toLowerCase();
  if (!s) return null;
  if (s === 'c++' || s.includes('cpp') || s.includes('c++')) return 'C++';
  if (s.includes('python') || s === 'py') return 'Python';
  if (s.includes('javascript') || s === 'js' || s.includes('node') || s.includes('react') || s.includes('typescript')) return 'JavaScript';
  if (s.includes('java') && !s.includes('javascript')) return 'Java';
  if (s === 'c') return 'C';
  return null;
};

export default function Assessments() {
  const [module, setModule] = useState('');
  const [settings, setSettings] = useState({ skill: '', language: 'Python', difficulty: 'Easy', count: 3, durationMinutes: 30, questionType: 'Conceptual' });
  const [languageTouched, setLanguageTouched] = useState(false);
  const [assessment, setAssessment] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [modificationTask, setModificationTask] = useState('');
  const [originalExecResult, setOriginalExecResult] = useState(null);
  const [modifiedExecResult, setModifiedExecResult] = useState(null);
  const [remaining, setRemaining] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('all');
  const [selectedResult, setSelectedResult] = useState(null);
  const [cycles, setCycles] = useState([]);
  const [verifiedSkills, setVerifiedSkills] = useState([]);
  const [retryingCycle, setRetryingCycle] = useState('');
  const [quizNextPending, setQuizNextPending] = useState(false);

  const selectedChoice = useMemo(() => choices.find((c) => c.id === module) || null, [module]);

  const stats = useMemo(() => {
    const completed = history.filter((item) => item.status === 'submitted' && typeof item.score === 'number');
    const activeSessions = history.filter((item) => item.status === 'active');
    const bestScore = completed.length ? Math.max(...completed.map((item) => item.score)) : null;
    const latestCompleted = completed[0] || null;
    return {
      total: history.length,
      completedCount: completed.length,
      bestScore,
      latestScore: latestCompleted?.score ?? null,
      latestActive: activeSessions[0] || null
    };
  }, [history]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'completed') return history.filter((item) => item.status === 'submitted');
    if (historyFilter === 'active') return history.filter((item) => item.status === 'active');
    return history;
  }, [history, historyFilter]);

  const loadHistory = async () => {
    try {
      const [assessmentResponse, skillResponse] = await Promise.all([api.get('/assessments'), api.get('/assessments/verified-skills')]);
      setHistory(assessmentResponse.data.assessments || []);
      setCycles(assessmentResponse.data.cycles || []);
      setVerifiedSkills(skillResponse.data.verifiedSkills || []);
    } catch { /* keep the current view usable if a background refresh fails */ }
  };

  useEffect(() => { loadHistory(); }, []);
  useEffect(() => {
    if (!assessment || assessment.status !== 'active') return undefined;
    const tick = () => setRemaining(Math.max(0, Math.ceil((new Date(assessment.expiresAt).getTime() - Date.now()) / 1000)));
    tick(); const timer = window.setInterval(tick, 1000); return () => window.clearInterval(timer);
  }, [assessment]);

  const formattedTime = useMemo(() => `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`, [remaining]);
  const updateAnswer = (index, key, value) => setAnswers((current) => current.map((item, i) => i === index ? { ...item, [key]: value } : item));
  const selectedSkillCycle = useMemo(() => cycles.find((cycle) => cycle.normalizedSkill === settings.skill.trim().toLowerCase().replace(/\s+/g, ' ') && cycle.status === 'collecting'), [cycles, settings.skill]);

  const handleSkillChange = (value) => {
    const inferred = !languageTouched ? inferLanguageFromSkill(value) : null;
    setSettings((current) => ({
      ...current,
      skill: value,
      ...(inferred ? { language: inferred } : {})
    }));
  };

  const selectModule = (nextModule) => {
    setModule(nextModule);
    setMessage('');
    if (nextModule === 'prediction') {
      setSettings((current) => ({ ...current, count: 1 }));
    }
  };

  const openSession = async (item) => {
    setMessage('');
    if (item.status === 'submitted' || item.status === 'expired') {
      try {
        const { data } = await api.get(`/assessments/${item._id}`);
        setSelectedResult(data.assessment || item);
      } catch {
        setSelectedResult(item);
      }
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.get(`/assessments/${item._id}`);
      const activeDoc = data.assessment || item;
      const q0 = activeDoc.questions?.[0] || {};
      setSelectedResult(null);
      setAssessment(activeDoc);
      setAnswers((activeDoc.questions || []).map((q) => ({
        code: q.originalCode || q.starterCode || '',
        modifiedCode: '', selectedOption: null
      })));
      setModificationTask(q0.modificationTask || q0.changeExplanation || '');
      setOriginalExecResult(null);
      setModifiedExecResult(null);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not open this session.');
    } finally {
      setBusy(false);
    }
  };

  const start = async (startNewCycle = false) => {
    setBusy(true); setMessage('');
    const effectiveCount = module === 'prediction' ? 1 : settings.count;
    // React passes the click event to a handler used directly as onClick. Keep
    // this field strictly boolean so Axios never tries to serialize that event.
    const newCycleRequested = startNewCycle === true;
    try {
      const { data } = await api.post('/assessments', { ...settings, count: effectiveCount, module, startNewCycle: newCycleRequested });
      const created = data.assessment;
      setAssessment(created);
      setAnswers((created.questions || []).map((q) => ({
        code: q.starterCode || '',
        originalPrediction: '',
        modifiedCode: '',
        modifiedPrediction: '',
        answer: '',
        selectedOption: null
      })));
      setModificationTask(created.questions?.[0]?.modificationTask || created.questions?.[0]?.changeExplanation || '');
      setOriginalExecResult(null);
      setModifiedExecResult(null);
      setSelectedResult(null);
      setQuizNextPending(false);
      loadHistory();
    } catch (error) {
      // Do not log request bodies, authorization headers, cookies, or provider
      // responses. This identifies whether serialization, transport, or API
      // handling failed without exposing sensitive data.
      console.error('Assessment generation request failed.', {
        phase: error.response ? 'api-response' : error.request ? 'transport' : 'request-preparation',
        status: error.response?.status,
        message: String(error.message || 'Unknown request error').slice(0, 300)
      });
      setMessage(error.response?.data?.message || (error.request
        ? 'Could not reach the assessment service. Check the API URL, server availability, and browser network/CORS diagnostics.'
        : 'Could not prepare the assessment request. Please retry.'));
    } finally {
      setBusy(false);
    }
  };

  const executeSnippet = async (codeToRun, stage = 'coding') => {
    setBusy(true); setMessage('');
    try {
      const { data } = await api.post('/assessments/execute', {
        code: codeToRun || '',
        language: assessment.language,
        input: stage === 'coding' ? (assessment.questions[0]?.samples?.[0]?.input || '') : ''
      });
      const result = data.result;
      if (stage === 'original') {
        setOriginalExecResult(result);
      } else if (stage === 'modified') {
        setModifiedExecResult(result);
      }
      setMessage(`${result.status || 'Execution complete'}${result.stdout !== undefined ? ` · Output: ${result.stdout || '(empty)'}` : ''}${result.stderr ? ` · ${result.stderr}` : ''}`);
      return result;
    } catch (error) {
      setMessage(error.response?.data?.message || 'Execution service is unavailable.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const revealMutation = async () => {
    const currentCode = answers[0]?.code || '';
    if (!currentCode.trim()) {
      setMessage('Write and execute the original program first before moving to the code modification step.');
      return;
    }
    if (!originalExecResult || originalExecResult.status !== 'Accepted') {
      setMessage('Run the original code first and make sure it executes cleanly (Accepted) before continuing.');
      return;
    }
    if (!(answers[0]?.originalPrediction || '').trim()) {
      setMessage('Enter your predicted output for the original code before continuing.');
      return;
    }

    setBusy(true); setMessage('');
    try {
      const { data } = await api.post(`/assessments/${assessment._id}/prediction/reveal`, {
        prediction: answers[0]?.originalPrediction || '',
        code: currentCode
      });
      setModificationTask(data.modificationTask || assessment.questions?.[0]?.modificationTask || assessment.questions?.[0]?.changeExplanation || '');
      setAnswers((current) => current.map((item, idx) => idx === 0 ? {
        ...item,
        modifiedCode: item.modifiedCode || currentCode
      } : item));
      setAssessment((current) => ({ ...current, predictionStage: 'modified' }));
      setMessage(
        data.originalCorrect
          ? 'Original output prediction matched! Now write and execute the requested code change yourself.'
          : 'Original prediction recorded. Now write and execute the requested code change yourself.'
      );
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not continue to the code modification stage.');
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (assessment?.module === 'prediction' && assessment?.predictionStage === 'modified') {
      if (!(answers[0]?.modifiedCode || '').trim()) {
        setMessage('Write your modified code implementation before submitting.');
        return;
      }
      if (!modifiedExecResult || modifiedExecResult.status !== 'Accepted') {
        setMessage('Execute your modified code first and make sure it runs cleanly before submitting.');
        return;
      }
    }

    setBusy(true); setMessage('');
    try {
      const { data } = await api.post(`/assessments/${assessment._id}/submit`, { answers });
      setAssessment(data.assessment);
      setHistory((items) => [data.assessment, ...items.filter((item) => item._id !== data.assessment._id)]);
      setSelectedResult(data.assessment);
      await loadHistory();
    } catch (error) {
      setMessage(error.response?.data?.message || 'Submission failed. Please review your answers and try again.');
    } finally {
      setBusy(false);
    }
  };

  const loadNextAdaptiveQuestion = async () => {
    try {
      const { data } = await api.post(`/assessments/${assessment._id}/quiz/next`);
      setQuizNextPending(false);
      if (data.completed) {
        setAssessment(data.assessment);
        setHistory((items) => [data.assessment, ...items.filter((item) => item._id !== data.assessment._id)]);
        setSelectedResult(data.assessment);
        setMessage(`Quiz completed. Your final score is ${data.assessment.score}/100.`);
        await loadHistory();
      } else {
        setAssessment(data.assessment);
        setAnswers([{ selectedOption: null }]);
        setMessage(`Answer recorded. Moving to ${data.progress?.difficulty || data.assessment.adaptive?.currentDifficulty || 'the next'} difficulty.`);
      }
    } catch (error) {
      setQuizNextPending(true);
      setMessage(error.response?.data?.message || 'Your answer was saved, but the next question is not ready. Try again shortly.');
    }
  };

  const submitAdaptiveAnswer = async () => {
    const selectedOption = answers[0]?.selectedOption;
    const questionIndex = assessment?.adaptive?.currentQuestionIndex ?? 0;
    if (!Number.isInteger(selectedOption)) {
      setMessage('Choose one answer before continuing.');
      return;
    }
    setBusy(true); setMessage('');
    try {
      await api.post(`/assessments/${assessment._id}/quiz/answer`, { selectedOption, questionIndex });
      setQuizNextPending(true);
      await loadNextAdaptiveQuestion();
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not record this answer. Please retry.');
    } finally { setBusy(false); }
  };

  const retryAggregation = async (cycleId) => {
    setRetryingCycle(cycleId); setMessage('');
    try {
      const { data } = await api.post(`/assessments/cycles/${cycleId}/aggregation/retry`);
      setCycles((items) => items.map((cycle) => cycle._id === cycleId ? { ...cycle, aggregation: { ...cycle.aggregation, ...data.aggregation } } : cycle));
      setMessage(data.aggregation.status === 'completed' ? 'Verified skill score generated.' : 'Aggregation retry requested. Its durable status is shown below.');
      await loadHistory();
    } catch (error) { setMessage(error.response?.data?.message || 'Could not retry verified-skill aggregation.'); }
    finally { setRetryingCycle(''); }
  };

  const runCode = async (index) => {
    await executeSnippet(answers[index]?.code || '', 'coding');
  };

  const getQuestionTag = (item) => {
    if (item.module === 'conceptual' || item.module === 'adaptive-quiz') {
      return [item.skill, item.questionType].filter(Boolean).join(' · ') || 'Conceptual';
    }
    return item.language || item.skill || '';
  };

  if (selectedResult?.status === 'submitted' || selectedResult?.status === 'expired') {
    const resultQuestions = selectedResult.questions || [];
    const resultAnswers = selectedResult.answers || [];
    return (
      <main className="assessment-page">
        <section className="assessment-report">
          <div className="report-topbar">
            <button className="assessment-back" onClick={() => { setSelectedResult(null); setAssessment(null); }}>← Back to assessments</button>
            <span className="assessment-eyebrow">ASSESSMENT REPORT</span>
          </div>
          <h1>{selectedResult.skill} · {selectedResult.module}</h1>
          <div className="assessment-score">{selectedResult.score ?? 0}<small>/100</small></div>
          <p>{selectedResult.report?.correct || 0} fully correct · {selectedResult.report?.partial || 0} partially correct · {selectedResult.report?.attempted || 0} attempted</p>
          <p>Difficulty: {selectedResult.difficulty} · Status: {selectedResult.status}</p>
          {resultQuestions.length > 0 && (
            <div className="report-breakdown">
              <h2>Question breakdown</h2>
              {resultQuestions.map((question, index) => {
                const detail = resultAnswers[index] || {};
                const qScore = selectedResult.module === 'coding'
                  ? (detail.total ? Math.round((detail.passed / detail.total) * 100) : 0)
                  : selectedResult.module === 'prediction'
                    ? Math.round((detail.score || 0) * 100)
                    : (detail.score ?? 0);
                return (
                  <article className="report-item" key={question._id || `${question.title}-${index}`}>
                    <div className="report-item-head">
                      <strong>Q{index + 1}: {question.title || 'Question'}</strong>
                      <span className="report-pill">{qScore}/100</span>
                    </div>
                    {question.prompt && <p className="report-prompt">{question.prompt}</p>}
                    {detail.answer && <p className="report-meta-line"><b>Your response:</b> {detail.answer}</p>}
                    {selectedResult.module === 'coding' && detail.total != null && (
                      <p className="report-meta-line"><b>Hidden tests passed:</b> {detail.passed} / {detail.total}</p>
                    )}
                    {selectedResult.module === 'prediction' && (
                      <>
                        <p className="report-meta-line">
                          <b>Original code executed:</b> {detail.originalCodeExecuted ? 'Yes' : 'No'} · <b>Original prediction:</b> {detail.originalCorrect ? 'Correct' : 'Incorrect'}
                        </p>
                        <p className="report-meta-line">
                          <b>Modified code executed:</b> {detail.modifiedCodeRuns ? 'Yes' : 'No'} · <b>Modified output/prediction match:</b> {(detail.modifiedOutputMatches || detail.modifiedCorrect) ? 'Yes' : 'Partial / Check output'}
                        </p>
                        {detail.modifiedCode && (
                          <pre className="sample-box"><b>Your modified code:</b>{'\n'}{detail.modifiedCode}</pre>
                        )}
                      </>
                    )}
                    {detail.feedback && <p className="report-meta-line"><b>Feedback:</b> {detail.feedback}</p>}
                    {Array.isArray(detail.strengths) && detail.strengths.filter(Boolean).length > 0 && (
                      <p className="report-meta-line"><b>Strengths:</b> {detail.strengths.filter(Boolean).join(', ')}</p>
                    )}
                    {Array.isArray(detail.misconceptions) && detail.misconceptions.filter(Boolean).length > 0 && (
                      <p className="report-meta-line"><b>Areas to improve:</b> {detail.misconceptions.filter(Boolean).join(', ')}</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className="assessment-page">
      {!assessment ? (
        <>
          <header className="assessment-header">
            <div>
              <span className="assessment-eyebrow">LEARN · PRACTICE · GROW</span>
              <h1>Skill assessments</h1>
              <p>Choose a format, set your focus, and get a personalized assessment.</p>
            </div>
            <div className="assessment-stats-strip" aria-label="Assessment summary">
              <div className="stat-chip">
                <span className="stat-label">Sessions</span>
                <strong className="stat-value">{stats.total}</strong>
              </div>
              <div className="stat-chip">
                <span className="stat-label">Best score</span>
                <strong className="stat-value">{stats.bestScore != null ? `${stats.bestScore}/100` : '—'}</strong>
              </div>
              <div className="stat-chip">
                <span className="stat-label">Latest score</span>
                <strong className="stat-value">{stats.latestScore != null ? `${stats.latestScore}/100` : '—'}</strong>
              </div>
              {stats.latestActive && (
                <button
                  type="button"
                  className="resume-banner-btn"
                  disabled={busy}
                  onClick={() => openSession(stats.latestActive)}
                >
                  <Sparkles size={15} /> Resume {stats.latestActive.skill} ({stats.latestActive.module}) →
                </button>
              )}
            </div>
          </header>

          <section className="assessment-cards" aria-label="Assessment modes">
            {choices.map(({ id, icon: Icon, title, badge, description }) => {
              const isSelected = module === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={isSelected}
                  className={`assessment-card ${isSelected ? 'selected' : ''}`}
                  onClick={() => selectModule(id)}
                >
                  <div className="card-top-bar" />
                  <div className="card-top-row">
                    <span className="assessment-icon"><Icon size={22} /></span>
                    <span className={`mode-pill ${isSelected ? 'active' : ''}`}>
                      {isSelected ? 'Selected ✓' : badge}
                    </span>
                  </div>
                  <strong>{title}</strong>
                  <span>{description}</span>
                  <small>{isSelected ? 'Active mode in session setup' : badge}</small>
                </button>
              );
            })}
          </section>

          <div className="selected-mode-banner" role="status" aria-live="polite">
            {selectedChoice ? (
              <>
                <span className="selected-dot"><CheckCircle2 size={16} /></span>
                <div>
                  <strong>Currently selected: {selectedChoice.title}</strong>
                  <span>{selectedChoice.description}</span>
                </div>
              </>
            ) : (
              <div>
                <strong>No assessment mode selected yet</strong>
                <span>Click one of the three cards above to choose how you want to be assessed.</span>
              </div>
            )}
          </div>

          <section className="assessment-config">
            <div className="config-header-block">
              <h2>Set up your session{selectedChoice ? ` · ${selectedChoice.title}` : ''}</h2>
              <p>Configure your topic and session rules before generating questions.</p>
            </div>

            <div className="config-zone">
              <span className="zone-label">1 · Topic &amp; Format</span>
              <div className="zone-grid two-col">
                <label>
                  Skill or technology
                  <input
                    placeholder="e.g. Python, C++, React, SQL"
                    value={settings.skill}
                    onChange={(e) => handleSkillChange(e.target.value)}
                  />
                </label>
                {['coding', 'prediction'].includes(module) ? (
                  <label>
                    Programming language
                    <select
                      value={settings.language}
                      onChange={(e) => {
                        setLanguageTouched(true);
                        setSettings({ ...settings, language: e.target.value });
                      }}
                    >
                      {languages.map((language) => <option key={language}>{language}</option>)}
                    </select>
                  </label>
                ) : module === 'conceptual' ? (
                  <label>
                    Question style
                    <select value={settings.questionType} onChange={(e) => setSettings({ ...settings, questionType: e.target.value })}>
                      {['Fundamental', 'Conceptual', 'Practical', 'Analytical', 'Scenario-based'].map((type) => <option key={type}>{type}</option>)}
                    </select>
                  </label>
                ) : <p className="stage-helper">Questions and answer keys are generated and evaluated securely by the backend.</p>}
              </div>
            </div>

            <div className="config-zone">
              <span className="zone-label">2 · Session Rules</span>
              <div className="zone-grid four-col">
                <label>
                  Difficulty
                  <select value={settings.difficulty} onChange={(e) => setSettings({ ...settings, difficulty: e.target.value })}>
                    {['Easy', 'Medium', 'Hard'].map((level) => <option key={level}>{level}</option>)}
                  </select>
                </label>
                <label>
                  Questions
                  <select value={module === 'prediction' ? 1 : settings.count} disabled={module === 'prediction'} onChange={(e) => setSettings({ ...settings, count: Number(e.target.value) })}>
                    {[1, 3, 5, 10].map((count) => <option key={count} value={count}>{count}</option>)}
                  </select>
                </label>
                <label>
                  Duration
                  <select value={settings.durationMinutes} onChange={(e) => setSettings({ ...settings, durationMinutes: Number(e.target.value) })}>
                    {[15, 30, 45, 60, 90].map((n) => <option key={n} value={n}>{n} minutes</option>)}
                  </select>
                </label>
                <button className="assessment-primary" disabled={busy || !module || !settings.skill.trim()} onClick={() => start(false)}>
                  {busy ? 'Preparing…' : 'Generate assessment'} <span>→</span>
                </button>
                {selectedSkillCycle && (
                  <button className="assessment-secondary" type="button" disabled={busy} onClick={() => start(true)}>
                    <RotateCcw size={15} /> Start new cycle
                  </button>
                )}
              </div>
              {selectedSkillCycle && <p className="stage-helper">A collecting {selectedSkillCycle.skill} cycle already exists. Starting a new cycle preserves its history and abandons its incomplete components.</p>}
            </div>
          </section>

          {message && <p className="assessment-message">{message}</p>}

          <section className="assessment-history" aria-label="Assessment cycle status">
            <div className="history-header-row">
              <div><h2>Verified-skill cycles</h2><p>Completing an assessment and generating its verified skill record are separate server-side steps.</p></div>
              <button type="button" className="filter-pill" disabled={busy} onClick={loadHistory}><RefreshCw size={13} /> Refresh</button>
            </div>
            {cycles.length ? cycles.slice(0, 8).map((cycle) => {
              const aggregation = cycle.aggregation || { status: 'idle', attempts: 0 };
              const retryable = cycle.status === 'collecting' && aggregation.status === 'failed';
              return <div className="history-row" key={cycle._id}>
                <div className="history-main">
                  <b>{cycle.skill}</b>
                  <div className="history-chips"><span className="meta-chip">Cycle: {cycle.status}</span><span className="meta-chip">Aggregation: {aggregation.status}</span>{aggregation.attempts ? <span className="meta-chip">Attempts: {aggregation.attempts}</span> : null}</div>
                  {aggregation.status === 'pending' && <small>Assessment results are saved; remaining validated components are required before a verified score can be generated.</small>}
                  {aggregation.status === 'processing' && <small>Verified-score generation is in progress and can recover safely if interrupted.</small>}
                  {aggregation.status === 'failed' && <small>Recovery can be retried without resubmitting completed assessments.</small>}
                  {aggregation.status === 'completed' && <small>Verified score finalized; historical components and score are immutable.</small>}
                </div>
                {retryable && <button type="button" className="assessment-secondary" disabled={retryingCycle === cycle._id} onClick={() => retryAggregation(cycle._id)}>{retryingCycle === cycle._id ? 'Retrying…' : 'Retry aggregation'}</button>}
              </div>;
            }) : <p className="assessment-empty">Cycles will appear after you generate an assessment.</p>}
          </section>

          <section className="assessment-history" aria-label="Verified skill scores">
            <div className="history-header-row"><div><h2>Verified skills</h2><p>Scores are generated only by the backend after all four components in one cycle are complete.</p></div><ShieldCheck size={22} color="#495bb8" /></div>
            {verifiedSkills.length ? verifiedSkills.map((record) => <article className="verified-skill-card" key={record._id}>
              <div><b>{record.skill}</b><p><strong>{record.overallScore}/100</strong> · {record.proficiency}</p></div>
              <div className="verified-components"><span>Quiz {record.componentScores?.['adaptive-quiz'] ?? '—'}</span><span>Coding {record.componentScores?.coding ?? '—'}</span><span>Prediction {record.componentScores?.prediction ?? '—'}</span><span>Conceptual {record.componentScores?.conceptual ?? '—'}</span></div>
              <p>Coverage: {record.assessmentCoverage}% · Evidence quality: {record.confidence}/100. Evidence quality measures the completeness and reliability of assessment evidence; it is not a calibrated probability.</p>
            </article>) : <p className="assessment-empty">No verified score yet. Complete the four modules in one assessment cycle.</p>}
          </section>

          <section className="assessment-history">
            <div className="history-header-row">
              <div>
                <h2>Recent assessments</h2>
                <p>Your saved scores and past sessions.</p>
              </div>
              {history.length > 0 && (
                <div className="history-filters" role="tablist" aria-label="Filter recent assessments">
                  {[
                    { id: 'all', label: `All (${history.length})` },
                    { id: 'completed', label: `Completed (${stats.completedCount})` },
                    { id: 'active', label: `Active (${history.filter((i) => i.status === 'active').length})` }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      className={`filter-pill ${historyFilter === tab.id ? 'active' : ''}`}
                      onClick={() => setHistoryFilter(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredHistory.length ? filteredHistory.slice(0, 8).map((item) => {
              const isCompleted = item.status === 'submitted';
              const isActive = item.status === 'active';
              return (
                <button key={item._id} type="button" className="history-row" onClick={() => openSession(item)}>
                  <div className="history-main">
                    <b>{item.skill}</b>
                    <div className="history-chips">
                      <span className="meta-chip">{item.module}</span>
                      <span className="meta-chip">{item.difficulty}</span>
                      <span className="meta-chip">{new Date(item.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                  <span className={`status-pill ${isCompleted ? 'score-ok' : isActive ? 'status-active' : 'status-expired'}`}>
                    {isCompleted ? (
                      <><Award size={14} /> {item.score ?? 0}/100</>
                    ) : isActive ? (
                      'Resume →'
                    ) : (
                      item.status
                    )}
                  </span>
                </button>
              );
            }) : (
              <p className="assessment-empty">
                {history.length ? 'No sessions match this filter.' : 'Your completed sessions will appear here.'}
              </p>
            )}
          </section>
        </>
      ) : (
        <>
          <header className="assessment-session-heading">
            <button className="assessment-back" onClick={() => { setAssessment(null); loadHistory(); }}>← Leave session</button>
            <div>
              <span className="assessment-eyebrow">{assessment.skill.toUpperCase()} · {assessment.difficulty.toUpperCase()}</span>
              <h1>{choices.find((item) => item.id === assessment.module)?.title}</h1>
            </div>
            <span className="assessment-timer"><Clock3 size={17} /> {formattedTime}</span>
          </header>
          {assessment.questions.map((question, index) => (
            <article className="assessment-question" key={`${question.title}-${index}`}>
              <div className="question-meta">
                <span>QUESTION {assessment.module === 'adaptive-quiz' ? (assessment.adaptive?.currentQuestionIndex ?? 0) + 1 : index + 1} OF {assessment.module === 'adaptive-quiz' ? assessment.questionCount : assessment.questions.length}</span>
                <span>{getQuestionTag(assessment)}</span>
              </div>
              <h2>{question.title || 'Question'}</h2>
              {assessment.module === 'coding' && (
                <>
                  <p className="question-prompt">{question.statement}</p>
                  <div className="question-details">
                    <div><b>Input</b><p>{question.input}</p></div>
                    <div><b>Output</b><p>{question.output}</p></div>
                  </div>
                  {question.samples?.map((sample, si) => (
                    <pre className="sample-box" key={si}>{`Sample input: ${sample.input ?? ''}
Expected output: ${sample.output ?? ''}`}</pre>
                  ))}
                  <textarea className="assessment-code" spellCheck="false" placeholder={question.starterCode || `# Write your ${assessment.language} solution here`} value={answers[index]?.code || ''} onChange={(e) => updateAnswer(index, 'code', e.target.value)} />
                  <div className="assessment-actions">
                    <button className="assessment-secondary" disabled={busy} onClick={() => runCode(index)}><Play size={15} /> Run sample</button>
                    <span>Runs through the secure execution service when configured.</span>
                  </div>
                </>
              )}
              {assessment.module === 'prediction' && (
                <>
                  <div className="prediction-step-banner">
                    <span><b>Step 1:</b> Write &amp; execute the original code + predict output</span>
                    <span>→</span>
                    <span><b>Step 2:</b> Write &amp; execute the new code change yourself</span>
                  </div>

                  <div className="prediction-windows">
                    <section>
                      <h3><Code2 size={16} /> Step 1 · Write &amp; execute original code</h3>
                      <p className="stage-helper">Reference snippet to trace or write/run in {assessment.language}:</p>
                      <pre className="reference-pre">{question.originalCode}</pre>
                      <label>
                        Your executable code (original program)
                        <textarea
                          className="assessment-code compact-code"
                          spellCheck="false"
                          disabled={assessment.predictionStage !== 'original'}
                          value={answers[index]?.code ?? question.originalCode ?? ''}
                          onChange={(e) => updateAnswer(index, 'code', e.target.value)}
                          placeholder={`Write or run the ${assessment.language} original code here…`}
                        />
                      </label>
                      <div className="assessment-actions">
                        <button
                          type="button"
                          className="assessment-secondary"
                          disabled={busy || assessment.predictionStage !== 'original'}
                          onClick={() => executeSnippet(answers[index]?.code ?? question.originalCode ?? '', 'original')}
                        >
                          <Play size={15} /> Run original code
                        </button>
                        {originalExecResult && (
                          <span className="exec-status-badge">
                            Status: <b>{originalExecResult.status}</b>
                            {originalExecResult.stdout !== undefined ? ` · Output: ${originalExecResult.stdout || '(empty)'}` : ''}
                          </span>
                        )}
                      </div>
                      {assessment.predictionStage === 'original' && (
                        <label>
                          Predict the original output
                          <textarea
                            value={answers[index]?.originalPrediction || ''}
                            onChange={(e) => updateAnswer(index, 'originalPrediction', e.target.value)}
                            placeholder="Write the expected output of the original code…"
                          />
                        </label>
                      )}
                    </section>

                    <section>
                      <h3><Braces size={16} /> Step 2 · Write &amp; execute your code change</h3>
                      {assessment.predictionStage !== 'modified' ? (
                        <div className="locked-stage-box">
                          <p><b>Locked until Step 1 succeeds</b></p>
                          <p>Run the original code cleanly and submit your original output prediction first. Then the assessment task for modifying the code will unlock here so you can write and execute the new code change yourself.</p>
                        </div>
                      ) : (
                        <>
                          <div className="task-callout">
                            <b>Assessment change task:</b>
                            <p>{modificationTask || question.changeExplanation}</p>
                          </div>
                          <label>
                            Write your modified code (implement the change yourself)
                            <textarea
                              className="assessment-code compact-code"
                              spellCheck="false"
                              value={answers[index]?.modifiedCode || ''}
                              onChange={(e) => updateAnswer(index, 'modifiedCode', e.target.value)}
                              placeholder={`Write the updated ${assessment.language} code implementing the requested change…`}
                            />
                          </label>
                          <div className="assessment-actions">
                            <button
                              type="button"
                              className="assessment-secondary"
                              disabled={busy}
                              onClick={() => executeSnippet(answers[index]?.modifiedCode || '', 'modified')}
                            >
                              <Play size={15} /> Run modified code
                            </button>
                            {modifiedExecResult && (
                              <span className="exec-status-badge">
                                Status: <b>{modifiedExecResult.status}</b>
                                {modifiedExecResult.stdout !== undefined ? ` · Output: ${modifiedExecResult.stdout || '(empty)'}` : ''}
                              </span>
                            )}
                          </div>
                          <label>
                            Predict / confirm the modified output
                            <textarea
                              value={answers[index]?.modifiedPrediction || ''}
                              onChange={(e) => updateAnswer(index, 'modifiedPrediction', e.target.value)}
                              placeholder="Enter the output produced by your modified code…"
                            />
                          </label>
                        </>
                      )}
                    </section>
                  </div>

                  {assessment.predictionStage === 'original' && (
                    <button className="assessment-primary inline-primary" disabled={busy} onClick={revealMutation}>
                      Complete Step 1 &amp; unlock code change task <span>→</span>
                    </button>
                  )}
                </>
              )}
              {assessment.module === 'conceptual' && (
                <>
                  <p className="question-prompt">{question.prompt}</p>
                  <label className="answer-label">
                    Your response
                    <textarea value={answers[index]?.answer || ''} onChange={(e) => updateAnswer(index, 'answer', e.target.value)} placeholder="Explain your reasoning and include an example where useful…" />
                  </label>
                </>
              )}
              {assessment.module === 'adaptive-quiz' && (
                <>
                  <p className="question-prompt">{question.prompt}</p>
                  <p className="stage-helper">Current difficulty: <b>{assessment.adaptive?.currentDifficulty || question.difficulty}</b> · {Math.max(0, assessment.questionCount - (assessment.adaptive?.currentQuestionIndex ?? 0) - 1)} remaining after this question</p>
                  <div className="quiz-options" role="radiogroup" aria-label={`Answer for question ${index + 1}`}>
                    {(question.options || []).map((option, optionIndex) => (
                      <label className="quiz-option" key={optionIndex}>
                        <input type="radio" name={`quiz-${index}`} checked={answers[index]?.selectedOption === optionIndex} onChange={() => updateAnswer(index, 'selectedOption', optionIndex)} />
                        <span>{option}</span>
                      </label>
                    ))}
                  </div>
                  {quizNextPending ? (
                    <button className="assessment-primary inline-primary" disabled={busy || remaining === 0} onClick={async () => { setBusy(true); await loadNextAdaptiveQuestion(); setBusy(false); }}>
                      {busy ? 'Loading…' : 'Load next question'} <RefreshCw size={16} />
                    </button>
                  ) : <button className="assessment-primary inline-primary" disabled={busy || remaining === 0} onClick={submitAdaptiveAnswer}>
                    {busy ? 'Recording…' : 'Submit answer & continue'} <Send size={16} />
                  </button>}
                </>
              )}
            </article>
          ))}
          {message && <p className="assessment-message">{message}</p>}
          {assessment.module !== 'adaptive-quiz' && (assessment.module !== 'prediction' || assessment.predictionStage === 'modified') ? (
            <button className="assessment-primary submit-assessment" disabled={busy || remaining === 0} onClick={submit}>
              {busy ? 'Submitting…' : 'Submit assessment'} <Send size={16} />
            </button>
          ) : null}
        </>
      )}
    </main>
  );
}
