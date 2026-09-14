import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import Alert from '../components/Alert';
import { THEME_OPTIONS, useTheme } from '../context/ThemeContext';

const initialForm = { projectTitle: '', projectDescription: '', domain: '', targetUsers: '', existingProblem: '', currentSolution: '', proposedSolution: '', projectObjective: '', additionalRequirements: '' };
const fieldRules = {
  projectTitle: ['Project title', 150, true], projectDescription: ['Project description', 2000, true], domain: ['Domain / industry', 100, true], targetUsers: ['Target users', 500, true], existingProblem: ['Existing problem', 2500, true], currentSolution: ['Current solution', 2000, false], proposedSolution: ['Proposed solution', 2500, true], projectObjective: ['Project objective', 1500, true], additionalRequirements: ['Additional requirements', 1500, false],
};
const sections = [
  ['Problem Statement', 'problemStatement'], ['Background', 'background'], ['Existing Situation', 'existingSituation'], ['Limitations of Existing Solutions', 'limitations'], ['Proposed Solution', 'proposedSolution'], ['Target Users', 'targetUsers'], ['Project Objectives', 'objectives'], ['Scope', 'scope'], ['Expected Benefits', 'expectedBenefits'], ['Expected Outcome', 'expectedOutcome'],
];

export default function ProblemStatementGenerator() {
  const { theme, setTheme } = useTheme();
  const formRef = useRef(null);
  const [mode, setMode] = useState('manual');
  const [ideas, setIdeas] = useState([]);
  const [selectedIdeaId, setSelectedIdeaId] = useState('');
  const [form, setForm] = useState(initialForm);
  const [result, setResult] = useState(null);
  const [loadingIdeas, setLoadingIdeas] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (mode !== 'existing' || ideas.length) return;
    setLoadingIdeas(true);
    api.get('/ai/project-ideas/saved').then(({ data }) => setIdeas(data.ideas || [])).catch((err) => setError(err.response?.data?.message || 'Unable to load saved project ideas.')).finally(() => setLoadingIdeas(false));
  }, [mode, ideas.length]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const selectIdea = (id) => {
    setSelectedIdeaId(id); setError(''); setSuccess(''); setResult(null);
    const idea = ideas.find((item) => item._id === id);
    if (!idea) return setForm(initialForm);
    setForm({
      projectTitle: idea.title || '', projectDescription: idea.description || '', domain: idea.domain || '',
      targetUsers: Array.isArray(idea.targetUsers) ? idea.targetUsers.join(', ') : '', existingProblem: idea.problem || '',
      currentSolution: '', proposedSolution: idea.solution || '', projectObjective: idea.expectedOutcome || '', additionalRequirements: '',
    });
  };
  const changeMode = (nextMode) => { setMode(nextMode); setSelectedIdeaId(''); setResult(null); setError(''); setSuccess(''); if (nextMode === 'manual') setForm(initialForm); };
  const validate = () => {
    for (const [key, [label, max, required]] of Object.entries(fieldRules)) {
      const value = form[key].trim();
      if (required && !value) return `${label} is required.`;
      if (value.length > max) return `${label} must be no more than ${max.toLocaleString()} characters.`;
    }
    if (mode === 'existing' && !selectedIdeaId) return 'Select a saved project idea, or switch to manual project entry.';
    return '';
  };
  const generate = async (event) => {
    event.preventDefault();
    if (loading) return;
    const validationError = validate();
    if (validationError) return setError(validationError);
    setLoading(true); setError(''); setSuccess(''); setResult(null);
    try {
      const payload = { ...Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()])), projectIdeaId: mode === 'existing' ? selectedIdeaId : null };
      const { data } = await api.post('/ai/problem-statement', payload);
      setResult(data.result);
      setSuccess('Your project-specific problem statement is ready.');
    } catch (err) { setError(err.response?.data?.message || 'Unable to generate a problem statement.'); }
    finally { setLoading(false); }
  };
  const edit = () => { setResult(null); setSuccess('You can now refine the project information and generate again.'); formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const copy = async () => {
    if (!result) return;
    const content = sections.map(([label, key]) => `${label}\n${Array.isArray(result[key]) ? result[key].map((item) => `• ${item}`).join('\n') : result[key]}`).join('\n\n');
    try { await navigator.clipboard.writeText(`${result.projectTitle}\n\n${content}`); setSuccess('Problem statement copied to your clipboard.'); } catch { setError('Your browser could not copy the document. Please select and copy it manually.'); }
  };
  const save = () => {
    if (!result) return;
    const content = sections.map(([label, key]) => `${label}\n${Array.isArray(result[key]) ? result[key].map((item) => `- ${item}`).join('\n') : result[key]}`).join('\n\n');
    const blob = new Blob([`${result.projectTitle}\n\n${content}`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${result.projectTitle.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'problem-statement'}.txt`; anchor.click(); URL.revokeObjectURL(url);
    setSuccess('Problem statement saved as a text document.');
  };

  const field = (key, label, placeholder, multiline = true) => <label className={multiline ? 'problem-field full' : 'problem-field'}>{label}{!fieldRules[key][2] && <span> Optional</span>}{multiline ? <textarea maxLength={fieldRules[key][1]} value={form[key]} onChange={(event) => update(key, event.target.value)} placeholder={placeholder} /> : <input maxLength={fieldRules[key][1]} value={form[key]} onChange={(event) => update(key, event.target.value)} placeholder={placeholder} />}<small>{form[key].length}/{fieldRules[key][1]}</small></label>;

  return <main className="problem-page"><header className="problem-hero"><div><p className="eyebrow">AI PROJECT MENTOR</p><h1>Turn your project idea into a clear problem statement.</h1><p>Build a project-specific, academic draft from your actual requirements—ready to refine for proposals and reports.</p></div><div className="mentor-header-tools"><select className="mentor-theme-select" value={theme} onChange={(event) => setTheme(event.target.value)} aria-label="Choose appearance theme">{THEME_OPTIONS.map((option) => <option value={option.value} key={option.value}>{option.icon} {option.label}</option>)}</select><Link className="problem-link" to="/project-mentor/idea-generator">Idea generator</Link></div></header><Alert error={error} success={success}/><section className="problem-layout"><form className="problem-form" ref={formRef} onSubmit={generate}><section><div className="form-heading"><p className="eyebrow">PROJECT SELECTION</p><h2>Start with a saved idea or your own details</h2><p>Saved ideas populate the form and remain editable. Manual projects are not linked to a saved idea.</p></div><div className="mode-switch" role="group" aria-label="Project source"><button type="button" className={mode === 'existing' ? 'selected' : ''} onClick={() => changeMode('existing')}>Existing project idea</button><button type="button" className={mode === 'manual' ? 'selected' : ''} onClick={() => changeMode('manual')}>Enter manually</button></div>{mode === 'existing' && <label className="problem-field full">Select saved ProjectIdea<select value={selectedIdeaId} onChange={(event) => selectIdea(event.target.value)} disabled={loadingIdeas}><option value="">{loadingIdeas ? 'Loading saved ideas…' : 'Choose a saved project idea'}</option>{ideas.map((idea) => <option value={idea._id} key={idea._id}>{idea.title}</option>)}</select>{!loadingIdeas && !ideas.length && <small>No saved ideas yet. <Link to="/project-mentor/idea-generator">Generate and save an idea first</Link>, or enter a project manually.</small>}</label>}</section><section className="problem-details"><div className="form-heading"><p className="eyebrow">PROJECT INFORMATION</p><h2>Describe the project clearly</h2></div><div className="problem-fields">{field('projectTitle', 'Project title', 'e.g. Student Skill-Based Project Team Matcher', false)}{field('domain', 'Domain / industry', 'e.g. Education technology', false)}{field('projectDescription', 'Project description', 'Describe what the project will do and the context it will operate in.')}{field('targetUsers', 'Target users', 'Who will use or benefit from this project?')}{field('existingProblem', 'Existing problem', 'Explain the specific problem, its impact, and who experiences it.')}{field('currentSolution', 'Current solution', 'What approaches, tools, or manual processes are currently used?')}{field('proposedSolution', 'Proposed solution', 'Explain how your project plans to address the problem.')}{field('projectObjective', 'Project objective', 'State the outcome your project is intended to achieve.')}{field('additionalRequirements', 'Additional requirements', 'Add scope constraints, assumptions, or other relevant context.')}</div></section><button className="generate-button" disabled={loading}>{loading ? 'Generating your problem statement…' : 'Generate problem statement'}</button></form><section className="problem-results" aria-live="polite">{loading ? <div className="problem-empty"><div className="pulse-orb">✦</div><h2>Drafting your problem statement</h2><p>Analysing the project context, affected users, existing limitations, scope, and intended outcome.</p></div> : !result ? <div className="problem-empty"><div>✦</div><h2>Your document will appear here</h2><p>Provide the required project information to generate all ten proposal-ready sections.</p></div> : <article className="problem-document"><div className="problem-document-header"><div><p className="eyebrow">GENERATED RESULT</p><h2>{result.projectTitle}</h2><p>A project-specific draft based only on the information you provided.</p></div><div className="problem-actions"><button type="button" onClick={edit}>Edit</button><button type="button" onClick={generate}>Regenerate</button><button type="button" onClick={copy}>Copy</button><button type="button" className="primary-action" onClick={save}>Save</button></div></div><div className="problem-sections">{sections.map(([label, key]) => <section className="problem-section" key={key}><h3>{label}</h3>{Array.isArray(result[key]) ? <ul>{result[key].map((item, index) => <li key={`${key}-${index}`}>{item}</li>)}</ul> : <p>{result[key]}</p>}</section>)}</div></article>}</section></section></main>;
}
