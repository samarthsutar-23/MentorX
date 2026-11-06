import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import Alert from '../components/Alert';
import Loader, { Spinner } from '../components/Loader';

const empty = { projectTitle: '', projectDescription: '', domain: '', targetUsers: '', existingProblem: '', currentSolution: '', proposedSolution: '', projectObjective: '', additionalRequirements: '' };
const fields = { projectTitle: ['Project title', 150, true], projectDescription: ['Project description', 2000, true], domain: ['Domain / industry', 100, true], targetUsers: ['Target users', 500, true], existingProblem: ['Existing problem', 2500, true], currentSolution: ['Current solution', 2000, false], proposedSolution: ['Proposed solution', 2500, true], projectObjective: ['Project objective', 1500, true], additionalRequirements: ['Additional requirements', 1500, false] };
const sections = [['Problem Statement', 'problemStatement'], ['Background', 'background'], ['Existing Situation', 'existingSituation'], ['Limitations of Existing Solutions', 'limitations'], ['Proposed Solution', 'proposedSolution'], ['Target Users', 'targetUsers'], ['Project Objectives', 'objectives'], ['Scope', 'scope'], ['Expected Benefits', 'expectedBenefits'], ['Expected Outcome', 'expectedOutcome']];

export default function ProblemStatementGenerator() {
  const formRef = useRef(null);
  const resultsRef = useRef(null);
  const [mode, setMode] = useState('manual');
  const [ideas, setIdeas] = useState([]);
  const [selectedIdeaId, setSelectedIdeaId] = useState('');
  const [form, setForm] = useState(empty);
  const [result, setResult] = useState(null);
  const [loadingIdeas, setLoadingIdeas] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const scrollToResults = () => window.requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));

  useEffect(() => {
    if (mode !== 'existing' || ideas.length) return;
    setLoadingIdeas(true);
    api.get('/ai/project-ideas/saved').then(({ data }) => setIdeas(data.ideas || [])).catch((err) => setError(err.response?.data?.message || 'Unable to load saved project ideas.')).finally(() => setLoadingIdeas(false));
  }, [mode, ideas.length]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const selectIdea = (id) => {
    setSelectedIdeaId(id); setError(''); setSuccess(''); setResult(null);
    const idea = ideas.find((item) => item._id === id);
    if (!idea) return setForm(empty);
    setForm({ projectTitle: idea.title || '', projectDescription: idea.description || '', domain: idea.domain || '', targetUsers: Array.isArray(idea.targetUsers) ? idea.targetUsers.join(', ') : '', existingProblem: idea.problem || '', currentSolution: '', proposedSolution: idea.solution || '', projectObjective: idea.expectedOutcome || '', additionalRequirements: '' });
  };
  const changeMode = (nextMode) => { setMode(nextMode); setSelectedIdeaId(''); setResult(null); setError(''); setSuccess(''); if (nextMode === 'manual') setForm(empty); };
  const validate = () => {
    for (const [key, [label, limit, required]] of Object.entries(fields)) { const value = form[key].trim(); if (required && !value) return `${label} is required.`; if (value.length > limit) return `${label} must be no more than ${limit.toLocaleString()} characters.`; }
    return mode === 'existing' && !selectedIdeaId ? 'Select a saved project idea, or switch to manual project entry.' : '';
  };
  const generate = async (event) => {
    event?.preventDefault(); if (loading) return;
    const validationError = validate(); if (validationError) { setError(validationError); scrollToResults(); return; }
    setLoading(true); setError(''); setSuccess(''); setResult(null); scrollToResults();
    try { const payload = { ...Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()])), projectIdeaId: mode === 'existing' ? selectedIdeaId : null }; const { data } = await api.post('/ai/problem-statement', payload); setResult(data.result); setSuccess('Your project-specific problem statement is ready.'); scrollToResults(); }
    catch (err) { setError(err.response?.data?.message || 'Unable to generate a problem statement.'); scrollToResults(); }
    finally { setLoading(false); }
  };
  const documentText = () => sections.map(([label, key]) => `${label}\n${Array.isArray(result[key]) ? result[key].map((item) => `• ${item}`).join('\n') : result[key]}`).join('\n\n');
  const copy = async () => { try { await navigator.clipboard.writeText(`${result.projectTitle}\n\n${documentText()}`); setSuccess('Problem statement copied to your clipboard.'); } catch { setError('Your browser could not copy the document. Please select and copy it manually.'); } };
  const save = () => { const blob = new Blob([`${result.projectTitle}\n\n${documentText()}`], { type: 'text/plain;charset=utf-8' }); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `${result.projectTitle.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'problem-statement'}.txt`; link.click(); URL.revokeObjectURL(url); setSuccess('Problem statement saved as a text document.'); };
  const field = (key, placeholder, multiline = true) => <label className="problem-field"><span className="field-label">{fields[key][0]}{!fields[key][2] && <em className="field-optional">Optional</em>}</span>{multiline ? <textarea maxLength={fields[key][1]} value={form[key]} onChange={(event) => update(key, event.target.value)} placeholder={placeholder} /> : <input maxLength={fields[key][1]} value={form[key]} onChange={(event) => update(key, event.target.value)} placeholder={placeholder} />}<small>{form[key].length}/{fields[key][1]}</small></label>;

  return <main className="problem-page page-main" data-page-layout="problem-statement">
    <header className="problem-hero"><div><p className="eyebrow">AI PROJECT MENTOR</p><h1>Turn your project idea into a clear problem statement.</h1><p>Build a project-specific, academic draft from your actual requirements—ready to refine for proposals and reports.</p></div><div className="mentor-header-tools"><Link className="problem-link" to="/project-mentor/idea-generator">Idea generator</Link></div></header>
    <Alert success={success} />
    <section className="problem-flow">
      <form className="problem-form" ref={formRef} onSubmit={generate}>
        <fieldset className="problem-editable-controls" disabled={loading}>
          <section className="problem-selection"><div className="form-heading"><p className="eyebrow">PROJECT SELECTION</p><h2>Start with a saved idea or your own details</h2><p>Saved ideas populate the form and remain editable. Manual projects are not linked to a saved idea.</p></div><div className="problem-selection-controls"><div className="mode-switch" role="group" aria-label="Project source"><button type="button" className={mode === 'existing' ? 'selected' : ''} onClick={() => changeMode('existing')}>Existing project idea</button><button type="button" className={mode === 'manual' ? 'selected' : ''} onClick={() => changeMode('manual')}>Enter manually</button></div>{mode === 'existing' && <label className="problem-field">Select saved ProjectIdea<select value={selectedIdeaId} onChange={(event) => selectIdea(event.target.value)} disabled={loadingIdeas}><option value="">{loadingIdeas ? 'Loading saved ideas…' : 'Choose a saved project idea'}</option>{ideas.map((idea) => <option value={idea._id} key={idea._id}>{idea.title}</option>)}</select>{!loadingIdeas && !ideas.length && <small>No saved ideas yet. <Link to="/project-mentor/idea-generator">Generate and save an idea first</Link>, or enter a project manually.</small>}</label>}</div></section>
          <section className="problem-details"><div className="form-heading"><p className="eyebrow">PROJECT INFORMATION</p><h2>Describe the project clearly</h2></div><div className="problem-fields">{field('projectTitle', 'e.g. Student Skill-Based Project Team Matcher', false)}{field('domain', 'e.g. Education technology', false)}{field('targetUsers', 'Who will use or benefit from this project?')}</div><div className="problem-text-fields">{field('projectDescription', 'Describe what the project will do and the context it will operate in.')}{field('existingProblem', 'Explain the specific problem, its impact, and who experiences it.')}{field('currentSolution', 'What approaches, tools, or manual processes are currently used?')}{field('proposedSolution', 'Explain how your project plans to address the problem.')}{field('projectObjective', 'State the outcome your project is intended to achieve.')}{field('additionalRequirements', 'Add scope constraints, assumptions, or other relevant context.')}</div></section>
        </fieldset>
        <button className="generate-button" disabled={loading} aria-busy={loading}>{loading ? <><Spinner /> Generating your problem statement...</> : 'Generate problem statement'}</button>
      </form>
      <section className="problem-results" ref={resultsRef} aria-live="polite">{loading ? <Loader title="Writing your problem statement" text="Turning your project details into ten proposal-ready sections." steps={['Reading your project details…', 'Defining the problem and objectives…', 'Drafting the proposed solution…', 'Polishing the final document…']} /> : error ? <div className="result-feedback"><Alert error={error} /><button type="button" className="text-button" onClick={generate}>Try again</button></div> : !result ? <div className="problem-empty"><div>✦</div><h2>Your document will appear here</h2><p>Provide the required project information to generate all ten proposal-ready sections.</p></div> : <article className="problem-document"><div className="problem-document-header"><div><p className="eyebrow">GENERATED RESULT</p><h2>{result.projectTitle}</h2><p>A project-specific draft based only on the information you provided.</p></div><div className="problem-actions"><button type="button" onClick={() => { setResult(null); setSuccess('You can now refine the project information and generate again.'); formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>Edit</button><button type="button" onClick={generate}>Regenerate</button><button type="button" onClick={copy}>Copy</button><button type="button" className="primary-action" onClick={save}>Download</button></div></div><div className="problem-sections">{sections.map(([label, key]) => <section className="problem-section" key={key}><h3>{label}</h3>{Array.isArray(result[key]) ? <ul>{result[key].map((item, index) => <li key={`${key}-${index}`}>{item}</li>)}</ul> : <p>{result[key]}</p>}</section>)}</div></article>}</section>
    </section>
  </main>;
}
