import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import Alert from '../components/Alert';
import Loader, { Spinner } from '../components/Loader';
import FeasibilityReport from '../components/FeasibilityReport';

const blankManual = { title: '', description: '', techStack: '', domain: '', projectType: '', objective: '', requiredSkills: '', keyFeatures: '' };
const blankConstraints = { availableTime: '', budget: '', teamSize: 'Individual', teamRoles: '', expectedUsers: '', dataRequirements: '', dataAvailability: '', resources: '', complexity: 'Medium', marketContext: '', deadline: '' };
const toList = (value) => value.split(',').map((item) => item.trim()).filter(Boolean);

export default function FeasibilityAnalysis() {
  const navigate = useNavigate();
  const reportRef = useRef(null);
  const [savedIdeas, setSavedIdeas] = useState([]); const [source, setSource] = useState('saved'); const [savedIdeaId, setSavedIdeaId] = useState('');
  const [manual, setManual] = useState(blankManual); const [constraints, setConstraints] = useState(blankConstraints); const [analysis, setAnalysis] = useState(null); const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const setManualField = (key, value) => setManual((current) => ({ ...current, [key]: value }));
  const setConstraint = (key, value) => setConstraints((current) => ({ ...current, [key]: value }));
  const scrollToReport = () => window.requestAnimationFrame(() => reportRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  const loadHistory = async () => { try { const { data } = await api.get('/feasibility-analyses'); setHistory(data.analyses || []); } catch (err) { setError(err.response?.data?.message || 'Could not load saved feasibility analyses.'); } };
  useEffect(() => { api.get('/ai/project-ideas/saved').then(({ data }) => setSavedIdeas(data.ideas || [])).catch((err) => setError(err.response?.data?.message || 'Could not load your saved ideas.')); loadHistory(); }, []);
  const payload = () => ({ ...(source === 'saved' ? { savedIdeaId } : { manualProject: { ...manual, techStack: toList(manual.techStack), requiredSkills: toList(manual.requiredSkills), keyFeatures: toList(manual.keyFeatures) } }), constraints });
  const validateForAnalysis = () => {
    if (source === 'saved' && !savedIdeaId) return 'Choose a saved idea or switch to manual project input.';
    if (source === 'manual' && !manual.title.trim()) return 'Enter a project title before checking feasibility.';
    if (source === 'manual' && !manual.description.trim()) return 'Describe the manual project before checking feasibility.';
    return '';
  };
  const analyze = async (event) => {
    event?.preventDefault();
    const validationMessage = validateForAnalysis();
    if (validationMessage) {
      setError(validationMessage);
      scrollToReport();
      return;
    }

    setLoading(true); setAnalysis(null); setError(''); setSuccess(''); scrollToReport();
    try {
      const body = payload();
      const { data } = await api.post('/ai/feasibility', body);
      setAnalysis({ ...data.analysis, projectSnapshot: data.project });
      scrollToReport();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to analyse feasibility right now.');
      scrollToReport();
    } finally { setLoading(false); }
  };
  const save = async () => { setSaving(true); setError(''); try { const { data } = await api.post('/feasibility-analyses', payload()); setAnalysis(data.analysis); setSuccess(data.message); loadHistory(); } catch (err) { setError(err.response?.data?.message || 'Unable to save this analysis.'); } finally { setSaving(false); } };
  const remove = async (id) => { if (!window.confirm('Delete this saved feasibility analysis?')) return; try { await api.delete(`/feasibility-analyses/${id}`); setHistory((items) => items.filter((item) => item._id !== id)); setSuccess('Feasibility analysis deleted.'); } catch (err) { setError(err.response?.data?.message || 'Unable to delete this analysis.'); } };
  const text = (label, key, placeholder, group = 'constraints') => <label>{label}<input value={group === 'manual' ? manual[key] : constraints[key]} onChange={(event) => group === 'manual' ? setManualField(key, event.target.value) : setConstraint(key, event.target.value)} placeholder={placeholder} /></label>;
  const select = (label, key, options) => <label>{label}<select value={constraints[key]} onChange={(event) => setConstraint(key, event.target.value)}>{options.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>;

  return <main className="mentor-page feasibility-page page-main" data-page-layout="feasibility-analysis">
    <header className="mentor-hero"><div><p className="eyebrow">AI PROJECT MENTOR</p><h1>Test your project’s <em>realistic path</em> forward.</h1><p>Compare your project with your current capabilities, practical constraints, and the evidence you provide.</p></div></header>
    <Alert success={success} />
    <section className="feasibility-flow">
      <form className="mentor-form feasibility-form" onSubmit={analyze}>
        <div className="form-heading"><h2>Project and constraints</h2><p>Your profile skills, experience, and interests are included automatically. Add details only where the project needs context.</p></div>
        <fieldset className="feasibility-editable-controls" disabled={loading}>
          <div className="mode-switch" role="group" aria-label="Project source"><button type="button" className={source === 'saved' ? 'selected' : ''} onClick={() => setSource('saved')}>Existing saved idea</button><button type="button" className={source === 'manual' ? 'selected' : ''} onClick={() => setSource('manual')}>Enter manually</button></div>
          <div className="feasibility-form-columns">
            <fieldset className="mentor-step feasibility-project-section"><legend>Project / idea input</legend>{source === 'saved' ? (savedIdeas.length ? <label>Saved idea<select value={savedIdeaId} onChange={(event) => setSavedIdeaId(event.target.value)}><option value="">Select a saved idea</option>{savedIdeas.map((idea) => <option key={idea._id} value={idea._id}>{idea.title}</option>)}</select></label> : <div className="no-projects"><p>No saved AI-generated ideas found. Generate and save an idea from the AI Idea Generator first.</p><button type="button" className="text-button" onClick={() => navigate('/project-mentor/idea-generator')}>Open AI Idea Generator</button></div>) : <div className="feasibility-context-grid">{text('Project title', 'title', 'e.g. Campus mentor matching platform', 'manual')}<label className="feasibility-wide">Description<textarea value={manual.description} onChange={(event) => setManualField('description', event.target.value)} placeholder="What will the project do, for whom, and why?" /></label>{text('Technology stack', 'techStack', 'React, Node.js, MongoDB', 'manual')}{text('Domain', 'domain', 'e.g. Education', 'manual')}{text('Project type', 'projectType', 'e.g. Web application', 'manual')}<label className="feasibility-wide">Objective <span className="field-optional">Optional</span><textarea value={manual.objective} onChange={(event) => setManualField('objective', event.target.value)} placeholder="What outcome do you want to achieve?" /></label>{text('Required skills', 'requiredSkills', 'Comma-separated', 'manual')}{text('Key features', 'keyFeatures', 'Comma-separated', 'manual')}</div>}</fieldset>
            <fieldset className="mentor-step feasibility-context-section"><legend>Feasibility context</legend><div className="feasibility-context-grid">{select('Available development time', 'availableTime', ['', '2 weeks', '1 month', '2 months', '3 months', '6 months', 'Custom'])}{select('Budget', 'budget', ['', 'Free / ₹0', 'Below ₹5,000', '₹5,000–₹10,000', '₹10,000–₹25,000', 'Above ₹25,000'])}{select('Current team size', 'teamSize', ['Individual', '2 members', '3 members', '4 members', '5+ members'])}{select('Complexity', 'complexity', ['Low', 'Medium', 'High'])}{text('Team roles / coverage', 'teamRoles', 'e.g. frontend, backend, UI design')}{text('Expected users or scale', 'expectedUsers', 'e.g. Pilot with 50 students')}{text('Data requirements', 'dataRequirements', 'e.g. Public course data and user preferences')}{text('Data availability', 'dataAvailability', 'e.g. Public data available; consent needed')}{text('Resources available', 'resources', 'e.g. Laptop, GitHub, free cloud tier')}{text('Deadline', 'deadline', 'e.g. End of semester')}<label className="feasibility-wide">Market / industry context <span className="field-optional">Optional</span><textarea value={constraints.marketContext} onChange={(event) => setConstraint('marketContext', event.target.value)} placeholder="Target users, alternatives, constraints, or assumptions you want assessed." /></label></div></fieldset>
          </div>
        </fieldset>
        <button className="generate-button" disabled={loading || (source === 'saved' && !savedIdeas.length)} aria-busy={loading}>{loading ? <><Spinner /> Analysing your project...</> : 'Check feasibility'}</button>
      </form>
      <section className="results-pane feasibility-results" ref={reportRef} aria-live="polite">{loading ? <Loader title="Testing your project's feasibility" text="Comparing your skills, time, budget and team with what the project needs." steps={['Reading your project details…', 'Matching your skills to the required stack…', 'Checking time and budget fit…', 'Scoring risks and next steps…']} /> : error ? <div className="result-feedback"><Alert error={error} /><button type="button" className="text-button" onClick={analyze}>Try again</button></div> : analysis ? <FeasibilityReport analysis={analysis} onSave={save} saving={saving} /> : <div className="empty-mentor"><div>◈</div><h2>Your feasibility report will appear here</h2><p>Select a project or describe one manually, then provide the constraints you know.</p></div>}</section>
    </section>
    <section className="feasibility-history"><div className="results-heading"><div><p className="eyebrow">SAVED ANALYSES</p><h2>Feasibility history</h2></div></div>{history.length ? <div className="history-grid">{history.map((item) => <article key={item._id}><span>{item.overallFeasibility.score}%</span><div><h3>{item.projectSnapshot.title}</h3><p>{item.overallFeasibility.classification} · {new Date(item.createdAt).toLocaleDateString()}</p></div><button type="button" className="text-button" onClick={() => { setAnalysis(item); scrollToReport(); }}>View</button><button type="button" className="text-button danger-button" onClick={() => remove(item._id)}>Delete</button></article>)}</div> : <p className="history-empty">Saved feasibility analyses will appear here.</p>}</section>
  </main>;
}
