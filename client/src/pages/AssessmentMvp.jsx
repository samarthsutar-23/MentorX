import { useEffect, useMemo, useState } from 'react';
import { Award, CircleAlert, LoaderCircle, RotateCcw, Send } from 'lucide-react';
import api from '../services/api';
import { getApiErrorMessage } from '../services/apiErrors';
import './AssessmentMvp.css';

const freshAnswers = (sections = []) => Object.fromEntries(sections.map((section) => [
  section.id,
  Object.fromEntries(section.items.map((item) => [item.id, ''])),
]));

const makeSubmissionKey = () => globalThis.crypto?.randomUUID?.()
  || `assessment-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function AssessmentMvp() {
  const [catalog, setCatalog] = useState(null);
  const [results, setResults] = useState([]);
  const [skillId, setSkillId] = useState('');
  const [answers, setAnswers] = useState({});
  const [latestResult, setLatestResult] = useState(null);
  const [submissionKey, setSubmissionKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/assessments/catalog'), api.get('/assessments/results')])
      .then(([catalogResponse, resultsResponse]) => {
        if (!active) return;
        const baseCatalog = catalogResponse.data;
        const initialSkill = baseCatalog.skills?.[0]?.id || '';
        setResults(resultsResponse.data.results || []);
        setSkillId(initialSkill);
        return initialSkill ? api.get('/assessments/catalog', { params: { skillId: initialSkill } }) : null;
      })
      .then((skillResponse) => {
        if (active && skillResponse) {
          setCatalog(skillResponse.data);
          setAnswers(freshAnswers(skillResponse.data.sections));
        }
      })
      .catch((requestError) => active && setError(getApiErrorMessage(requestError, 'Could not load assessments.')))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const changeSkill = async (nextSkillId) => {
    setSkillId(nextSkillId);
    setLatestResult(null);
    setSubmissionKey('');
    setError('');
    setLoading(true);
    try {
      const response = await api.get('/assessments/catalog', { params: { skillId: nextSkillId } });
      setCatalog(response.data);
      setAnswers(freshAnswers(response.data.sections));
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Could not load this assessment.'));
    } finally {
      setLoading(false);
    }
  };

  const allAnswered = useMemo(() => Boolean(catalog?.sections?.length) && catalog.sections.every((section) => section.items.every((item) => String(answers[section.id]?.[item.id] || '').trim())), [catalog, answers]);
  const latestResultBySkill = new Map();
  for (const result of results) {
    if (result.skill?.id && !latestResultBySkill.has(result.skill.id)) latestResultBySkill.set(result.skill.id, result.id);
  }

  const updateAnswer = (sectionId, itemId, value) => {
    setAnswers((current) => ({ ...current, [sectionId]: { ...current[sectionId], [itemId]: value } }));
    setSubmissionKey('');
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    const key = submissionKey || makeSubmissionKey();
    setSubmissionKey(key);
    setSubmitting(true);
    try {
      const response = await api.post('/assessments/results', { skillId, submissionKey: key, answers });
      const result = response.data.result;
      setLatestResult(result);
      setResults((current) => [result, ...current.filter((item) => item.id !== result.id)].slice(0, 50));
      setSubmissionKey('');
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Could not submit this assessment.'));
    } finally {
      setSubmitting(false);
    }
  };

  const startAgain = () => {
    setAnswers(freshAnswers(catalog?.sections));
    setLatestResult(null);
    setSubmissionKey('');
    setError('');
  };

  return (
    <main className="assessment-page page-main">
      <header className="assessment-heading">
        <div><p className="eyebrow">SKILL EVALUATION</p><h1>Verified skills</h1><p>Complete four short sections to get a saved, server-scored result.</p></div>
        <div className="assessment-badge"><Award size={21} /><span>Four sections<br /><b>100% total</b></span></div>
      </header>

      <div className="assessment-disclaimer"><CircleAlert size={18} /><p>{catalog?.disclaimer || 'Predefined questions use objective answers and a basic text rubric. Coding questions do not run code and do not verify secure coding proficiency.'}</p></div>
      {error && <div className="assessment-alert" role="alert"><CircleAlert size={17} />{error}</div>}

      {loading ? <div className="assessment-loading"><LoaderCircle size={22} className="assessment-spin" /> Loading assessment…</div> : (
        <>
          <form className="assessment-form" onSubmit={submit}>
            <section className="assessment-skill panel">
              <label htmlFor="assessment-skill">Technical skill</label>
              <select id="assessment-skill" value={skillId} onChange={(event) => changeSkill(event.target.value)} disabled={submitting}>
                {catalog?.skills?.map((skill) => <option key={skill.id} value={skill.id}>{skill.name}</option>)}
              </select>
              <span>Each completed submission gets a new server-generated cycle ID.</span>
            </section>

            {catalog?.sections?.map((section, sectionIndex) => (
              <section className="assessment-section panel" key={section.id}>
                <header><span className="assessment-section-number">0{sectionIndex + 1}</span><div><h2>{section.name}</h2><p>{section.weight}% of total score · {section.items.length} questions</p></div></header>
                {section.id === 'coding' && <p className="assessment-section-note">Code reasoning questions only. No submitted code is executed.</p>}
                {section.items.map((question, questionIndex) => (
                  <fieldset className="assessment-question" key={question.id}>
                    <legend><span>{questionIndex + 1}.</span> {question.prompt}</legend>
                    {question.type === 'choice' ? (
                      <div className="assessment-options">
                        {question.options.map((option) => (
                          <label className={answers[section.id]?.[question.id] === option.id ? 'selected' : ''} key={option.id}>
                            <input type="radio" name={`${section.id}-${question.id}`} value={option.id} checked={answers[section.id]?.[question.id] === option.id} onChange={() => updateAnswer(section.id, question.id, option.id)} />
                            <span>{option.label}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <div className="assessment-text-answer">
                        <textarea value={answers[section.id]?.[question.id] || ''} maxLength={3000} rows={4} onChange={(event) => updateAnswer(section.id, question.id, event.target.value)} aria-label={`Answer: ${question.prompt}`} />
                        <small>{question.rubricGuidance} Rubric: {question.rubricCriteria?.join('; ')}.</small>
                      </div>
                    )}
                  </fieldset>
                ))}
              </section>
            ))}

            <div className="assessment-submit-row"><p>All answers are required. Scores are calculated and stored by the server.</p><button className="assessment-submit" type="submit" disabled={!allAnswered || submitting}>{submitting ? <><LoaderCircle size={16} className="assessment-spin" /> Scoring…</> : <><Send size={16} /> Submit assessment</>}</button></div>
          </form>

          {latestResult && <ScoreReport result={latestResult} onAgain={startAgain} />}

          <section className="assessment-history panel">
            <div className="assessment-history-heading"><div><p className="eyebrow">SAVED RESULTS</p><h2>Verified skills</h2></div><span>{latestResultBySkill.size} current skills · {results.length} cycles</span></div>
            <p className="assessment-history-note">These are results from predefined assessments, not credentials. The coding section uses selected answers and does not execute code. Newest completed cycle appears first; older cycles are retained.</p>
            {results.length ? <div className="assessment-result-list">{results.map((result) => <article key={result.id}>
              <div className="assessment-result-skill"><b>{result.skill.name}</b><small>{latestResultBySkill.get(result.skill.id) === result.id ? 'Current score · ' : 'Previous cycle · '}{new Date(result.createdAt).toLocaleDateString()}</small></div>
              <strong>{result.overallScore}%</strong><span className="assessment-level">{result.proficiency}</span>
              <button type="button" onClick={() => setLatestResult(result)}>View breakdown</button>
            </article>)}</div> : <div className="assessment-empty"><Award size={24} /><h3>No assessed skills yet</h3><p>Complete all four sections above to save your first result.</p></div>}
          </section>
        </>
      )}
    </main>
  );
}

function ScoreReport({ result, onAgain }) {
  return <section className="assessment-report panel" aria-live="polite">
    <div className="assessment-report-head"><div><p className="eyebrow">ASSESSMENT COMPLETE</p><h2>{result.skill.name}</h2><p>Cycle {result.cycleId}</p></div><div className="assessment-overall"><b>{result.overallScore}</b><span>/ 100</span><small>{result.proficiency}</small></div></div>
    <div className="assessment-breakdown">{result.sections.map((section) => <article key={section.moduleId}><div><b>{section.name}</b><span>{section.weight}% weight</span></div><strong>{section.score}%</strong><div className="assessment-meter"><i style={{ width: `${section.score}%` }} /></div><small>{section.earned}/{section.possible} rubric points · contributes {section.weightedContribution} points</small></article>)}</div>
    <button className="assessment-reset" type="button" onClick={onAgain}><RotateCcw size={15} /> Start another cycle</button>
  </section>;
}
