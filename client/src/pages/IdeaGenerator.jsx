import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import Alert from '../components/Alert';
import Loader, { Spinner } from '../components/Loader';

const technologies = ['HTML', 'CSS', 'JavaScript', 'React', 'Node.js', 'Express', 'MongoDB', 'Python', 'Java', 'C++', 'Machine Learning', 'Deep Learning', 'Data Science', 'NLP', 'Computer Vision', 'Generative AI', 'SQL', 'Power BI', 'Other'];
const domains = ['Healthcare', 'Education', 'Finance', 'Agriculture', 'Cybersecurity', 'E-commerce', 'Environment', 'Transportation', 'Social Impact', 'Entertainment', 'Other'];
const initial = { projectTitle: '', domain: 'Education', preferredTechnologies: [], experienceLevel: 'Beginner', age: '', projectType: 'Web Application', teamSize: 'Individual', availableTime: '1 month', budget: 'Free / ₹0', objective: '', previousExperience: '', additionalRequirements: '' };
const toggle = (items, item) => items.includes(item) ? items.filter((value) => value !== item) : [...items, item];

export default function IdeaGenerator() {
  const navigate = useNavigate();
  const resultsRef = useRef(null);
  const [form, setForm] = useState(initial);
  const [result, setResult] = useState(null);
  const [savedTitles, setSavedTitles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const titleFromObjective = (objective) => objective.trim().replace(/[.!?]+$/, '').split(/\s+/).slice(0, 9).join(' ') || 'Personalized Project';
  const select = (label, key, options) => <label>{label}<select value={form[key]} onChange={(event) => update(key, event.target.value)}>{options.map((item) => <option key={item}>{item}</option>)}</select></label>;
  const validateForGeneration = () => {
    if (!form.preferredTechnologies.length) return 'Choose at least one preferred technology before generating ideas.';
    if (!form.objective.trim()) return 'Describe what you want to achieve before generating ideas.';
    return '';
  };

  useEffect(() => {
    if (!loading && !result && !error) return;
    const timer = window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    return () => window.clearTimeout(timer);
  }, [loading, result, error]);

  const generate = async (event) => {
    event.preventDefault();
    const validationMessage = validateForGeneration();
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    setLoading(true); setError(''); setSuccess(''); setResult(null); setSavedTitles([]);
    try {
      const projectTitle = form.projectTitle || titleFromObjective(form.objective);
      const { data } = await api.post('/ai/project-ideas', { ...form, technicalSkills: form.preferredTechnologies, projectTitle });
      const generatedIdeas = Array.isArray(data?.ideas) ? data.ideas : Array.isArray(data?.data?.ideas) ? data.data.ideas : null;
      if (!generatedIdeas) throw new Error('The AI response did not include project ideas.');
      setResult({ ...data, ideas: generatedIdeas, userProfileSummary: data?.userProfileSummary || data?.data?.userProfileSummary || {} });
    } catch (err) { setError(err.response?.data?.message || err.message || 'Unable to generate personalized ideas.'); }
    finally { setLoading(false); }
  };
  const save = async (idea) => {
    try { const { data } = await api.post('/ai/project-ideas/save', idea); setSavedTitles((items) => [...items, idea.title]); setSuccess(data.message); }
    catch (err) { setError(err.response?.data?.message || 'Unable to save this idea.'); }
  };
  const openReport = (idea) => navigate('/project-mentor/report/new', { state: { idea } });

  return <main className="mentor-page page-main" data-page-layout="idea-generator">
    <header className="mentor-hero"><div><p className="eyebrow">AI PROJECT MENTOR</p><h1>Build a project that fits you.</h1><p>Get project recommendations tailored to your goals, resources, and technical strengths.</p></div><div className="mentor-header-tools"><div className="mentor-badge">✦<span>Personalized<br />recommendations</span></div></div></header>
    <Alert success={success} />
    <section className="mentor-grid idea-workspace">
      <form className="mentor-form" onSubmit={generate}>
        <div className="form-heading"><h2>Tell us about your project</h2><p>Follow the steps below. Your objective has the highest impact on every recommendation.</p></div>
        <div className="idea-context-grid"><fieldset className="mentor-step"><legend>1. Domain</legend>{select('Choose the project domain', 'domain', domains)}</fieldset>
        <fieldset className="mentor-step"><legend>3. Project details</legend><div className="form-pair">{select('Experience level', 'experienceLevel', ['Beginner', 'Intermediate', 'Advanced'])}<label>Age<input type="number" min="13" max="100" value={form.age} onChange={(event) => update('age', event.target.value)} placeholder="Optional" /></label>{select('Project type', 'projectType', ['Web Application', 'Mobile Application', 'AI/ML', 'Data Science', 'SaaS', 'Enterprise Application', 'Automation', 'Other'])}{select('Team size', 'teamSize', ['Individual', '2 members', '3 members', '4 members', '5+ members'])}{select('Available duration', 'availableTime', ['2 weeks', '1 month', '2 months', '3 months', '6 months', 'Custom'])}{select('Budget / cost', 'budget', ['Free / ₹0', 'Below ₹5,000', '₹5,000–₹10,000', '₹10,000–₹25,000', '₹25,000–₹50,000', 'Above ₹50,000'])}</div></fieldset></div>
        <fieldset className="mentor-step"><legend>2. Preferred technologies</legend><p>Select at least one technology. These shape each project’s stack and suitability score.</p><div className="select-chips">{technologies.map((item) => <button type="button" key={item} className={form.preferredTechnologies.includes(item) ? 'selected' : ''} onClick={() => update('preferredTechnologies', toggle(form.preferredTechnologies, item))}>{item}</button>)}</div></fieldset>
        <fieldset className="mentor-step"><legend>4. Project objective</legend><label>What do you want to achieve with this project?<span>Required — Your project objective guides the recommendations generated for you.</span><textarea maxLength="600" value={form.objective} onChange={(event) => update('objective', event.target.value)} placeholder="Example: I want to help college students find suitable teammates for academic projects based on their skills." /></label></fieldset>
        <label>Previous project experience<textarea value={form.previousExperience} onChange={(event) => update('previousExperience', event.target.value)} /></label><label>Additional requirements<textarea value={form.additionalRequirements} onChange={(event) => update('additionalRequirements', event.target.value)} /></label>
        <button className="generate-button" disabled={loading}>{loading ? <><Spinner /> Your mentor is analysing your profile...</> : '5. Generate exactly 5 personalized ideas'}</button>
      </form>
      <section className="results-pane" ref={resultsRef} aria-live="polite">{loading ? <Loader title="Finding your best-fit ideas" text="Assessing your objective, domain, technology, scope, time, budget, and team setup." steps={['Reading your objective…', 'Matching technologies to your skill level…', 'Scoring feasibility, time and budget…', 'Ranking the five best-fit ideas…']} /> : error ? <div className="result-feedback"><Alert error={error} /><button type="button" className="text-button" onClick={generate}>Try again</button></div> : !result ? <div className="empty-mentor"><div>✦</div><h2>Your project ideas will appear here</h2><p>Complete the required objective and technology selection to receive independent recommendations.</p></div> : !result.ideas.length ? <div className="result-feedback"><div className="empty-mentor"><div>✦</div><h2>No project ideas were generated</h2><p>Try refining your objective or technology preferences, then generate again.</p></div><button type="button" className="text-button" onClick={generate}>Try again</button></div> : <><div className="results-heading"><div><p className="eyebrow">PERSONALIZED SHORTLIST</p><h2>Five ideas for your objective</h2></div><p>{result.userProfileSummary.skillLevel} · {result.userProfileSummary.domain}</p></div><div className="idea-cards">{result.ideas.map((idea) => <article className="idea-card" key={idea.title}><div className="score">{idea.personalizedMatch?.overallScore ?? '—'}<small>% match</small></div><div><span className="difficulty">{idea.difficulty}</span><h3>{idea.title}</h3><p>{idea.description}</p><div className="idea-meta"><span>◷ {idea.estimatedDuration}</span><span>₹ {idea.estimatedBudget}</span></div><div className="chips">{(idea.technologyStack || []).slice(0, 4).map((tech) => <span key={tech}>{tech}</span>)}</div><div className="idea-actions"><button type="button" onClick={() => openReport(idea)}>View report</button><button type="button" disabled={savedTitles.includes(idea.title)} onClick={() => save(idea)}>{savedTitles.includes(idea.title) ? 'Saved' : 'Save idea'}</button></div></div></article>)}</div></>}</section>
    </section>
  </main>;
}
