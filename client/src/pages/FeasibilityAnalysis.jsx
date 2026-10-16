import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import Alert from '../components/Alert';
import FeasibilityReport from '../components/FeasibilityReport';
import Loader, { Spinner, SkeletonCards } from '../components/Loader';
import { REPORT_PATH, storePreview } from '../utils/feasibilityPreview';
import { writeTabLoading } from '../utils/tabLoading';

const blankManual = { title: '', description: '', techStack: '', domain: '', projectType: '', objective: '', requiredSkills: '', keyFeatures: '' };
const blankConstraints = { availableTime: '', budget: '', teamSize: 'Individual', teamRoles: '', expectedUsers: '', dataRequirements: '', dataAvailability: '', resources: '', complexity: 'Medium', marketContext: '', deadline: '' };
const toList = (value) => value.split(',').map((item) => item.trim()).filter(Boolean);

export default function FeasibilityAnalysis() {
  const navigate = useNavigate();
  const resultsRef = useRef(null);
  const [ideas, setIdeas] = useState([]);
  const [ideasLoading, setIdeasLoading] = useState(true);
  const [source, setSource] = useState('saved');
  const [ideaId, setIdeaId] = useState('');
  const [manual, setManual] = useState(blankManual);
  const [constraints, setConstraints] = useState(blankConstraints);
  const [analysis, setAnalysis] = useState(null);
  const [report, setReport] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const updateManual = (key, value) => setManual((current) => ({ ...current, [key]: value }));
  const updateConstraint = (key, value) => setConstraints((current) => ({ ...current, [key]: value }));

  const loadHistory = async () => {
    try {
      const { data } = await api.get('/feasibility-analyses');
      setHistory(data.analyses || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load saved feasibility analyses.');
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    api.get('/ai/project-ideas/saved')
      .then(({ data }) => setIdeas(data.ideas || []))
      .catch((err) => setError(err.response?.data?.message || 'Could not load your saved ideas.'))
      .finally(() => setIdeasLoading(false));
    loadHistory();
    // Refresh history when returning from a report tab where an analysis may have been saved.
    const refresh = () => loadHistory();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  const scrollToResults = () => setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);

  const payload = () => ({
    ...(source === 'saved'
      ? { ideaId }
      : { manualProject: { ...manual, techStack: toList(manual.techStack), requiredSkills: toList(manual.requiredSkills), keyFeatures: toList(manual.keyFeatures) } }),
    constraints,
  });

  const analyze = async (event) => {
    event.preventDefault();
    if (source === 'saved' && !ideaId) return setError('Choose a saved idea or switch to manual project input.');
    // Open the tab now, inside the click, so the browser doesn't block it; it is pointed at the report once ready.
    const tab = window.open('', '_blank');
    writeTabLoading(tab, 'Generating your feasibility report…');
    setLoading(true); setError(''); setSuccess(''); setReport(null); setAnalysis(null);
    try {
      const { data } = await api.post('/ai/feasibility', payload());
      const id = storePreview({ analysis: data.analysis, project: data.project, payload: payload() });
      if (id && tab) {
        tab.location.href = `${REPORT_PATH}/${id}`;
        setReport({ id, title: data.project?.title, classification: data.analysis.overallFeasibility.classification, score: data.analysis.overallFeasibility.score });
      } else {
        // Pop-ups blocked or storage unavailable: show the report on this page instead.
        tab?.close();
        setAnalysis({ ...data.analysis, projectSnapshot: data.project });
        setSuccess('Your browser blocked the new tab, so the report is shown below.');
        scrollToResults();
      }
    } catch (err) {
      tab?.close();
      setError(err.response?.data?.message || 'Unable to analyse feasibility right now.');
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    setSaving(true); setError('');
    try {
      const { data } = await api.post('/feasibility-analyses', payload());
      setAnalysis(data.analysis);
      setSuccess(data.message);
      loadHistory();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save this analysis.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this saved feasibility analysis?')) return;
    setError('');
    try {
      await api.delete(`/feasibility-analyses/${id}`);
      setHistory((items) => items.filter((item) => item._id !== id));
      setSuccess('Feasibility analysis deleted.');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to delete this analysis.');
    }
  };

  const textField = (label, key, placeholder, group = 'constraints') => (
    <label>{label}
      <input
        value={group === 'manual' ? manual[key] : constraints[key]}
        onChange={(event) => (group === 'manual' ? updateManual(key, event.target.value) : updateConstraint(key, event.target.value))}
        placeholder={placeholder}
      />
    </label>
  );
  const selectField = (label, key, options, withBlank = false) => (
    <label>{label}
      <select value={constraints[key]} onChange={(event) => updateConstraint(key, event.target.value)}>
        {withBlank && <option value="">Not specified</option>}
        {options.map((item) => <option key={item}>{item}</option>)}
      </select>
    </label>
  );

  return (
    <main className="mentor-page feasibility-page">
      <header className="mentor-hero">
        <div>
          <p className="eyebrow">AI PROJECT MENTOR</p>
          <h1>Test your project’s <em>realistic path</em> forward.</h1>
          <p>Compare your project with your current capabilities, practical constraints, and the evidence you provide.</p>
        </div>
        <div className="mentor-header-tools" />
      </header>

      <Alert error={error} success={success} />

      <form className="mentor-form feasibility-form" onSubmit={analyze}>
        <div className="feasibility-form-heading">
          <div className="form-heading">
            <h2>Project and constraints</h2>
            <p>Your profile skills, experience, and interests are included automatically. Add details only where the project needs context.</p>
          </div>
          <div className="mode-switch" role="group" aria-label="Project source">
            <button type="button" className={source === 'saved' ? 'selected' : ''} onClick={() => setSource('saved')}>Existing saved idea</button>
            <button type="button" className={source === 'manual' ? 'selected' : ''} onClick={() => setSource('manual')}>Enter manually</button>
          </div>
        </div>

        <div className="feasibility-columns">
          {source === 'saved' ? (
            <fieldset className="mentor-step feasibility-col feasibility-col-source">
              <legend>Selected saved idea</legend>
              {ideasLoading ? (
                <SkeletonCards count={1} />
              ) : ideas.length ? (
                <label>Idea
                  <select value={ideaId} onChange={(event) => setIdeaId(event.target.value)}>
                    <option value="">Select a saved idea</option>
                    {ideas.map((idea) => <option value={idea._id} key={idea._id}>{idea.title}</option>)}
                  </select>
                </label>
              ) : (
                <div className="no-projects">
                  <p>No saved ideas are available.</p>
                  <button type="button" className="text-button" onClick={() => navigate('/project-mentor/idea-generator')}>Generate ideas</button>
                </div>
              )}
            </fieldset>
          ) : (
            <fieldset className="mentor-step feasibility-col feasibility-col-source">
              <legend>Manual project details</legend>
              {textField('Project title', 'title', 'e.g. Campus mentor matching platform', 'manual')}
              <label>Description
                <textarea required value={manual.description} onChange={(event) => updateManual('description', event.target.value)} placeholder="What will the project do, for whom, and why?" />
              </label>
              {textField('Technology stack', 'techStack', 'React, Node.js, MongoDB', 'manual')}
              {textField('Domain', 'domain', 'e.g. Education', 'manual')}
              {textField('Project type', 'projectType', 'e.g. Web application', 'manual')}
              <label>Objective
                <textarea value={manual.objective} onChange={(event) => updateManual('objective', event.target.value)} placeholder="What outcome do you want to achieve?" />
              </label>
              {textField('Required skills', 'requiredSkills', 'Comma-separated', 'manual')}
              {textField('Key features', 'keyFeatures', 'Comma-separated', 'manual')}
            </fieldset>
          )}

          <fieldset className="mentor-step feasibility-col feasibility-col-context">
            <legend>Feasibility context</legend>
            <div className="feasibility-context-grid">
              {selectField('Available development time', 'availableTime', ['2 weeks', '1 month', '2 months', '3 months', '6 months', 'Custom'], true)}
              {selectField('Budget', 'budget', ['Free / ₹0', 'Below ₹5,000', '₹5,000–₹10,000', '₹10,000–₹25,000', 'Above ₹25,000'], true)}
              {selectField('Current team size', 'teamSize', ['Individual', '2 members', '3 members', '4 members', '5+ members'])}
              {selectField('Complexity', 'complexity', ['Low', 'Medium', 'High'])}
              {textField('Team roles / coverage', 'teamRoles', 'e.g. frontend, backend, UI design')}
              {textField('Expected users or scale', 'expectedUsers', 'e.g. Pilot with 50 students')}
              {textField('Data requirements', 'dataRequirements', 'e.g. Public course data and user preferences')}
              {textField('Data availability', 'dataAvailability', 'e.g. Public data available; consent needed')}
              {textField('Resources available', 'resources', 'e.g. Laptop, GitHub, free cloud tier')}
              {textField('Deadline', 'deadline', 'e.g. End of semester')}
              <label className="feasibility-wide">Market / industry context
                <textarea value={constraints.marketContext} onChange={(event) => updateConstraint('marketContext', event.target.value)} placeholder="Target users, alternatives, constraints, or assumptions you want assessed." />
              </label>
            </div>
          </fieldset>
        </div>

        <button className="generate-button" disabled={loading}>
          {loading ? <><Spinner /> Assessing feasibility…</> : 'Analyze feasibility'}
        </button>
      </form>

      <section className="results-pane feasibility-results" ref={resultsRef}>
        {loading ? (
          <Loader
            title="Reviewing project feasibility"
            text="Comparing capabilities, technical scope, time, budget, data, resources, team, scale, and commercial assumptions."
            steps={['Reading your project details…', 'Matching your skills to the tech stack…', 'Weighing time, budget and team limits…', 'Assessing data, scale and commercial risk…']}
          />
        ) : analysis ? (
          <FeasibilityReport analysis={analysis} onSave={save} saving={saving} />
        ) : report ? (
          <div className="empty-mentor feasibility-opened">
            <div>◈</div>
            <h2>Your feasibility report is ready</h2>
            <p>{report.title ? `${report.title} · ` : ''}{report.classification} · {report.score}%. It opened in a new tab.</p>
            <a className="primary-action" href={`${REPORT_PATH}/${report.id}`} target="_blank" rel="noreferrer">Open report in new tab</a>
          </div>
        ) : (
          <div className="empty-mentor">
            <div>◈</div>
            <h2>Your feasibility report will appear here</h2>
            <p>Select a project or describe one manually, then provide the constraints you know.</p>
          </div>
        )}
      </section>

      <section className="feasibility-history">
        <div className="results-heading">
          <div>
            <p className="eyebrow">SAVED ANALYSES</p>
            <h2>Feasibility history</h2>
          </div>
        </div>
        {historyLoading ? (
          <SkeletonCards count={2} />
        ) : history.length ? (
          <div className="history-grid">
            {history.map((item) => (
              <article key={item._id}>
                <span>{item.overallFeasibility.score}%</span>
                <div>
                  <h3>{item.projectSnapshot.title}</h3>
                  <p>{item.overallFeasibility.classification} · {new Date(item.createdAt).toLocaleDateString()}</p>
                </div>
                <a className="text-button" href={`${REPORT_PATH}/${item._id}`} target="_blank" rel="noreferrer">View</a>
                <button type="button" className="text-button danger-button" onClick={() => remove(item._id)}>Delete</button>
              </article>
            ))}
          </div>
        ) : (
          <p className="history-empty">Saved feasibility analyses will appear here.</p>
        )}
      </section>
    </main>
  );
}
