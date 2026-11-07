import { useEffect, useState } from 'react';
import { Cpu, Trash2, RotateCw } from 'lucide-react';
import Alert from '../components/Alert';
import Loader, { Spinner } from '../components/Loader';
import api from '../services/api';
import { getApiErrorMessage } from '../services/apiErrors';
import './TechnologyStack.css';

const emptyForm = { projectTitle: '', problemStatement: '', projectDescription: '', domain: '', projectType: 'Web Application', mainFeatures: '', teamSize: 'Individual', availableTime: '', budget: '', skills: '', preferredTechnologies: '', expectedUsers: '', platform: '', additionalRequirements: '', aiMlRequirements: '', databaseRequirements: '', realtimeRequirements: '', previousExperience: '' };
const categoryLabels = { frontend: 'Frontend', backend: 'Backend', database: 'Database', aiMl: 'AI / ML', apis: 'APIs', authentication: 'Authentication', cloud: 'Cloud / Hosting', devops: 'DevOps', versionControl: 'Version control', testing: 'Testing', monitoring: 'Monitoring', integrations: 'Third-party integrations' };
const categories = Object.keys(categoryLabels);

export default function TechnologyStack() {
  const [form, setForm] = useState(emptyForm);
  const [ideas, setIdeas] = useState([]);
  const [savedIdeaId, setSavedIdeaId] = useState('');
  const [recommendation, setRecommendation] = useState(null);
  const [recommendationId, setRecommendationId] = useState('');
  const [isSaved, setIsSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [source, setSource] = useState('manual');
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const refreshHistory = async () => {
    try { const { data } = await api.get('/ai/technology-stack', { skipGlobalLoading: true }); setHistory(data.recommendations || []); }
    catch (err) { setError(getApiErrorMessage(err, 'Could not load saved recommendations.')); }
  };
  useEffect(() => {
    api.get('/ai/project-ideas/saved', { skipGlobalLoading: true }).then(({ data }) => setIdeas(data.ideas || [])).catch((err) => setError(getApiErrorMessage(err, 'Could not load saved project ideas.')));
    refreshHistory();
  }, []);

  const selectIdea = (id) => {
    setSavedIdeaId(id);
    const idea = ideas.find((item) => item._id === id);
    if (!idea) return;
    setForm((current) => ({ ...current, projectTitle: idea.title || '', problemStatement: idea.problem || '', projectDescription: idea.description || '', domain: idea.domain || '', mainFeatures: (idea.keyFeatures || []).join(', '), teamSize: idea.recommendedTeamSize || 'Individual', availableTime: idea.estimatedDuration || '', budget: idea.estimatedBudget || '', skills: (idea.requiredSkills || []).join(', '), preferredTechnologies: (idea.technologyStack || []).join(', ') }));
  };

  const generate = async (event) => {
    event?.preventDefault();
    if (form.projectTitle.trim().length < 3) { setError('Enter a project title with at least 3 characters.'); return; }
    if ((form.problemStatement + form.projectDescription).trim().length < 20) { setError('Add a project description or problem statement with at least 20 characters.'); return; }
    setLoading(true); setError(''); setSuccess('');
    try {
      const payload = { ...form, ...(source === 'saved' && savedIdeaId ? { savedIdeaId } : {}) };
      const { data } = await api.post('/ai/technology-stack', payload);
      if (!data?.recommendation?.recommendedStack || !data.recommendation.compatibility) throw new Error('The recommendation response was incomplete. Try again.');
      setRecommendation(data.recommendation); setRecommendationId(data.recommendation._id); setIsSaved(false); setSuccess('Recommendation generated. Save it to keep it in your history.');
    } catch (err) { setError(getApiErrorMessage(err, 'Unable to generate a technology recommendation.')); }
    finally { setLoading(false); }
  };

  const remove = async (id) => {
    try { await api.delete(`/ai/technology-stack/${id}`, { skipGlobalLoading: true }); setHistory((items) => items.filter((item) => item._id !== id)); setSuccess('Saved recommendation deleted.'); }
    catch (err) { setError(getApiErrorMessage(err, 'Unable to delete this recommendation.')); }
  };
  const saveRecommendation = async () => {
    if (!recommendationId || isSaved || saving) return;
    setSaving(true); setError('');
    try { await api.post(`/ai/technology-stack/${recommendationId}/save`, {}, { skipGlobalLoading: true }); setIsSaved(true); setSuccess('Recommendation saved to your history.'); await refreshHistory(); }
    catch (err) { setError(getApiErrorMessage(err, 'Unable to save this recommendation.')); }
    finally { setSaving(false); }
  };
  const openSaved = (item) => { setRecommendation(item.recommendation); setRecommendationId(item._id); setIsSaved(true); setForm({ ...emptyForm, ...item.inputData }); setSavedIdeaId(item.savedIdeaId || ''); setSource(item.savedIdeaId ? 'saved' : 'manual'); setError(''); setSuccess(''); };
  return <main className="mentor-page page-main technology-page">
    <header className="mentor-hero"><div><p className="eyebrow">AI PROJECT MENTOR</p><h1>Choose a stack that fits your project.</h1><p>Review your project requirements and get a practical stack matched to your goals, team skills, time, and budget.</p></div><div className="technology-mark" aria-hidden="true"><Cpu size={26} /></div></header>
    <Alert error={error} success={success} />
    <section className="mentor-grid technology-workspace">
      <form className="mentor-form technology-form" onSubmit={generate}>
        <div className="form-heading"><h2>Project context</h2><p>Saved ideas can fill in the details. Review or edit everything before generating.</p></div>
        <fieldset disabled={loading} className="technology-controls">
          <div className="technology-source" role="group" aria-label="Project source"><button type="button" className={source === 'manual' ? 'selected' : ''} onClick={() => setSource('manual')}>Enter manually</button><button type="button" className={source === 'saved' ? 'selected' : ''} onClick={() => setSource('saved')}>Use a saved idea</button></div>
          {source === 'saved' && <label>Saved project idea<select value={savedIdeaId} onChange={(event) => selectIdea(event.target.value)}><option value="">Select an idea</option>{ideas.map((idea) => <option key={idea._id} value={idea._id}>{idea.title}</option>)}</select>{!ideas.length && <span>No saved ideas yet. You can enter a project manually.</span>}</label>}
          <fieldset className="mentor-step"><legend>Project information</legend><label>Project title<input required minLength="3" maxLength="160" value={form.projectTitle} onChange={(event) => update('projectTitle', event.target.value)} placeholder="e.g. Campus accessibility assistant" /></label><div className="form-pair"><label>Domain<input value={form.domain} maxLength="120" onChange={(event) => update('domain', event.target.value)} placeholder="Education, healthcare…" /></label><label>Project type<select value={form.projectType} onChange={(event) => update('projectType', event.target.value)}>{['Web Application', 'Mobile Application', 'AI/ML', 'Data Science', 'SaaS', 'Automation', 'Other'].map((item) => <option key={item}>{item}</option>)}</select></label></div></fieldset>
          <fieldset className="mentor-step"><legend>Project requirements</legend><label>Problem statement<textarea maxLength="3000" value={form.problemStatement} onChange={(event) => update('problemStatement', event.target.value)} placeholder="What problem does this solve?" /></label><label>Project description<textarea maxLength="3000" value={form.projectDescription} onChange={(event) => update('projectDescription', event.target.value)} placeholder="What will the project do, and for whom?" /></label><label>Main features<textarea maxLength="3000" value={form.mainFeatures} onChange={(event) => update('mainFeatures', event.target.value)} placeholder="List the important features" /></label></fieldset>
          <fieldset className="mentor-step"><legend>Team & constraints</legend><div className="form-pair"><label>Team size<select value={form.teamSize} onChange={(event) => update('teamSize', event.target.value)}>{['Individual', '2 members', '3 members', '4 members', '5+ members'].map((item) => <option key={item}>{item}</option>)}</select></label><label>Available development time<input value={form.availableTime} onChange={(event) => update('availableTime', event.target.value)} placeholder="e.g. 8 weeks" /></label><label>Budget<input value={form.budget} onChange={(event) => update('budget', event.target.value)} placeholder="e.g. Free / ₹0" /></label><label>Expected users<input value={form.expectedUsers} onChange={(event) => update('expectedUsers', event.target.value)} placeholder="e.g. 500 monthly users" /></label></div><label>Team skills & skill levels<textarea maxLength="3000" value={form.skills} onChange={(event) => update('skills', event.target.value)} placeholder="e.g. React intermediate, Python beginner" /></label><label>Preferred technologies<textarea maxLength="3000" value={form.preferredTechnologies} onChange={(event) => update('preferredTechnologies', event.target.value)} placeholder="Optional" /></label><label>Previous experience<textarea maxLength="3000" value={form.previousExperience} onChange={(event) => update('previousExperience', event.target.value)} placeholder="Relevant project or team experience" /></label></fieldset>
          <details className="technology-optional"><summary>Technical requirements <span>Optional</span></summary><div className="form-pair"><label>Required platforms<input value={form.platform} onChange={(event) => update('platform', event.target.value)} placeholder="Web, iOS, Android…" /></label><label>AI / ML needs<input value={form.aiMlRequirements} onChange={(event) => update('aiMlRequirements', event.target.value)} placeholder="Optional" /></label><label>Database needs<input value={form.databaseRequirements} onChange={(event) => update('databaseRequirements', event.target.value)} placeholder="Optional" /></label><label>Real-time needs<input value={form.realtimeRequirements} onChange={(event) => update('realtimeRequirements', event.target.value)} placeholder="Optional" /></label></div><label>Additional requirements<textarea maxLength="3000" value={form.additionalRequirements} onChange={(event) => update('additionalRequirements', event.target.value)} placeholder="Security, integrations, deployment, or other constraints" /></label></details>
        </fieldset>
        <button className="generate-button" disabled={loading} aria-busy={loading}>{loading ? <><Spinner /> Generating technology recommendations…</> : 'Generate Technology Stack'}</button>
      </form>
      <section className="results-pane technology-results" aria-live="polite">{loading ? <Loader title="Generating technology recommendations" text="Matching your project requirements with team skills and constraints." steps={['Reading project requirements…', 'Comparing technology options…', 'Checking team, time and cost fit…', 'Preparing a practical recommendation…']} /> : recommendation ? <RecommendationView recommendation={recommendation} onRegenerate={() => generate()} onSave={saveRecommendation} saving={saving} isSaved={isSaved} /> : <div className="empty-mentor"><div><Cpu size={28} /></div><h2>No technology recommendation yet</h2><p>Enter or select your project information and generate a personalized technology stack.</p></div>}</section>
    </section>
    <section className="technology-history"><div className="results-heading"><div><p className="eyebrow">SAVED RECOMMENDATIONS</p><h2>Technology stack history</h2></div></div>{history.length ? history.map((item) => <article key={item._id}><button type="button" className="history-open" onClick={() => openSaved(item)}><b>{item.inputData?.projectTitle || 'Project recommendation'}</b><span>{new Date(item.createdAt).toLocaleDateString()}</span></button><button type="button" aria-label="Delete recommendation" className="history-delete" onClick={() => remove(item._id)}><Trash2 size={16} /></button></article>) : <p className="history-empty">Generated recommendations are saved here for your account.</p>}</section>
  </main>;
}

function RecommendationView({ recommendation: result, onRegenerate, onSave, saving, isSaved }) {
  return <div className="technology-report"><div className="results-heading"><div><p className="eyebrow">PERSONALIZED RECOMMENDATION</p><h2>Recommended technology stack</h2></div><div className="technology-actions"><button type="button" className="text-button" onClick={onSave} disabled={saving || isSaved}>{saving ? <><Spinner /> Saving…</> : isSaved ? 'Saved' : 'Save Recommendation'}</button><button type="button" className="text-button technology-regenerate" onClick={onRegenerate}><RotateCw size={15} /> Regenerate</button></div></div>
    <section className="technology-summary"><h3>Project summary</h3><p>{result.projectSummary}</p></section>
    <section className="technology-score"><div><span className="technology-score-value">{result.compatibility.overall}%</span><span>Overall compatibility</span></div><div className="compatibility-grid">{Object.entries(result.compatibility).filter(([key]) => key !== 'overall').map(([key, value]) => <div key={key}><div><span>{key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}</span><b>{value}%</b></div><progress max="100" value={value}>{value}%</progress></div>)}</div><small>System-generated fit estimates based on the project inputs; not industry rankings.</small></section>
    <div className="stack-categories">{categories.filter((category) => result.recommendedStack[category]?.length).map((category) => <section className="stack-category" key={category}><h3>{categoryLabels[category]}</h3>{result.recommendedStack[category].map((technology, index) => <article className="tech-item" key={`${technology.name}-${index}`}><div className="tech-title"><h4>{technology.name}</h4>{technology.version && <span>{technology.version}</span>}</div><p>{technology.why}</p><dl><div><dt>Used for</dt><dd>{technology.use}</dd></div><div><dt>Team fit</dt><dd>{technology.teamFit}</dd></div><div><dt>Complexity</dt><dd>{technology.complexity}</dd></div></dl>{technology.alternatives?.length > 0 && <p className="tech-alternatives"><b>Alternatives:</b> {technology.alternatives.join(', ')}</p>}</article>)}</section>)}</div>
    <section className="technology-report-section"><h3>Alternative stacks</h3><div className="alternative-grid">{result.alternatives.map((alternative, index) => <article key={`${alternative.name}-${index}`}><h4>{alternative.name}</h4><p><b>Choose when:</b> {alternative.whenToChoose}</p><p><b>Team fit:</b> {alternative.teamCompatibility}</p><div><span>Advantages</span><ul>{alternative.advantages?.map((item, i) => <li key={i}>{item}</li>)}</ul></div><div><span>Trade-offs</span><ul>{alternative.disadvantages?.map((item, i) => <li key={i}>{item}</li>)}</ul></div></article>)}</div></section>
    <section className="technology-report-section"><h3>Estimated cost</h3><p className="cost-note">Estimates depend on usage, provider, and region; verify current rates before committing.</p><div className="cost-grid">{[['Development', result.costEstimate.development], ['Deployment', result.costEstimate.deployment], ['Recurring', result.costEstimate.recurring]].map(([label, value]) => <article key={label}><b>{label}</b><p>{value}</p></article>)}</div></section>
    <section className="technology-report-section"><h3>Security recommendations</h3><ul>{result.securityRecommendations.map((item, index) => <li key={index}>{item}</li>)}</ul></section>
    <section className="technology-report-section"><h3>Deployment recommendation</h3><div className="deployment-list">{result.deploymentRecommendation.map((item, index) => <article key={index}><b>{item.area}</b><p>{item.recommendation}</p><small>{item.reason}</small></article>)}</div></section>
    <section className="technology-report-section learning-section"><h3>Complexity & learning requirements</h3><p><b>{result.developmentComplexity || 'Complexity'}:</b> {result.setupDifficulty}</p><ul>{result.learningRequirements.map((item, index) => <li key={index}>{item}</li>)}</ul></section>
    <section className="technology-final"><h3>Final recommendation</h3><p>{result.finalRecommendation}</p></section>
  </div>;
}
