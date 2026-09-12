import { useState } from 'react';
import api from '../services/api';
import Alert from '../components/Alert';
import { THEME_OPTIONS, useTheme } from '../context/ThemeContext';

const domains = [
  'Healthcare', 'Education', 'Finance', 'Agriculture', 'Cybersecurity',
  'E-commerce', 'Environment', 'Transportation', 'Social Impact', 'Entertainment', 'Other'
];

const targetUserOptions = [
  'Students', 'Teachers / Educators', 'Developers', 'Researchers', 'Businesses',
  'Healthcare Professionals', 'Farmers', 'Government Organizations', 'General Public', 'Other'
];

const refinementOptions = [
  { value: 'standard', label: 'Standard' },
  { value: 'technical', label: 'More Technical' },
  { value: 'concise', label: 'Concise' },
  { value: 'research-oriented', label: 'Research-Oriented' },
  { value: 'hackathon-oriented', label: 'Hackathon Pitch' },
  { value: 'simpler', label: 'Simpler Language' }
];

const initialForm = {
  projectIdea: '',
  domain: 'Education',
  targetUsers: 'Students',
  problem: '',
  existingSolution: '',
  mainObjective: '',
  refinementOption: 'standard'
};

export default function ProblemStatementGenerator() {
  const { theme, setTheme } = useTheme();
  const [form, setForm] = useState(initialForm);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleGenerate = async (e, customRefinement) => {
    if (e && e.preventDefault) e.preventDefault();

    if (!form.projectIdea.trim()) {
      return setError('Please provide your project idea.');
    }
    if (!form.problem.trim()) {
      return setError('Please describe the problem or pain point your project addresses.');
    }

    setLoading(true);
    setError('');
    setSuccess('');

    const payload = {
      ...form,
      refinementOption: customRefinement || form.refinementOption
    };

    try {
      const { data } = await api.post('/problem-statement/generate', payload);
      setResult(data);
      setSuccess('Problem statement generated successfully!');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate problem statement. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefinementChange = (optionValue) => {
    setForm((prev) => ({ ...prev, refinementOption: optionValue }));
    if (result) {
      handleGenerate(null, optionValue);
    }
  };

  const downloadReport = () => {
    if (!result) return;
    const content = `==================================================
MENTORX - STRUCTURED PROBLEM STATEMENT
==================================================

PROJECT TITLE:
${result.projectTitle}

DOMAIN: ${result.domain}
TARGET USERS: ${result.targetUsers}

--------------------------------------------------
1. PROBLEM STATEMENT
--------------------------------------------------
${result.problemStatement}

--------------------------------------------------
2. KEY PROBLEMS IDENTIFIED
--------------------------------------------------
${(result.keyProblems || []).map((p, i) => `${i + 1}. ${p}`).join('\n')}

--------------------------------------------------
3. PROJECT OBJECTIVES
--------------------------------------------------
${(result.objectives || []).map((o, i) => `${i + 1}. ${o}`).join('\n')}

--------------------------------------------------
4. PROPOSED SOLUTION
--------------------------------------------------
${result.proposedSolution}

--------------------------------------------------
5. EXPECTED OUTCOME
--------------------------------------------------
${result.expectedOutcome}

==================================================
Generated via MentorX Problem Statement Generator
Date: ${new Date().toLocaleDateString()}
==================================================`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const filename = `${result.projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-problem-statement.txt`;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setSuccess(`Downloaded ${filename}`);
  };

  return (
    <main className="mentor-page">
      <header className="mentor-hero">
        <div>
          <p className="eyebrow">✦ PROBLEM STATEMENT GENERATOR</p>
          <h1>Craft a Professional Problem Statement</h1>
          <p>
            Transform your raw project idea and pain points into a structured, engineering-grade problem statement ready for proposals, documentation, and hackathons.
          </p>
        </div>

        <div className="mentor-header-tools">
          <select
            className="mentor-theme-select"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            aria-label="Choose appearance theme"
          >
            {THEME_OPTIONS.map((option) => (
              <option value={option.value} key={option.value}>
                {option.icon} {option.label}
              </option>
            ))}
          </select>

          <div className="mentor-badge">
            ✦<span>Structured<br />proposals</span>
          </div>
        </div>
      </header>

      <Alert error={error} success={success} />

      <section className="mentor-grid">
        {/* INPUT FORM PANEL */}
        <form className="mentor-form" onSubmit={handleGenerate}>
          <div className="form-heading">
            <h2>Describe Your Project Context</h2>
            <p>Fill in the details below to generate a tailored problem statement.</p>
          </div>

          <label>
            What is your project idea? <span>Required</span>
            <textarea
              required
              rows={3}
              maxLength="1000"
              value={form.projectIdea}
              onChange={(e) => updateField('projectIdea', e.target.value)}
              placeholder="Describe your project idea in a few sentences... (e.g. I want to build a platform that helps college students find suitable teammates for hackathons based on their skills and interests.)"
            />
          </label>

          <div className="form-pair">
            <label>
              Project Domain <span>Required</span>
              <select
                value={form.domain}
                onChange={(e) => updateField('domain', e.target.value)}
              >
                {domains.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>

            <label>
              Target Users <span>Required</span>
              <select
                value={form.targetUsers}
                onChange={(e) => updateField('targetUsers', e.target.value)}
              >
                {targetUserOptions.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
          </div>

          <label>
            What problem does your project aim to solve? <span>Required</span>
            <textarea
              required
              rows={3}
              maxLength="1000"
              value={form.problem}
              onChange={(e) => updateField('problem', e.target.value)}
              placeholder="Describe the main difficulty, gap, or pain point that your project addresses..."
            />
          </label>

          <label>
            How is this problem currently being solved? <span>Optional</span>
            <textarea
              rows={2}
              maxLength="1000"
              value={form.existingSolution}
              onChange={(e) => updateField('existingSolution', e.target.value)}
              placeholder="Describe existing methods, systems, or alternatives currently used to address this problem..."
            />
          </label>

          <label>
            What is the main objective of your project? <span>Optional</span>
            <textarea
              rows={2}
              maxLength="1000"
              value={form.mainObjective}
              onChange={(e) => updateField('mainObjective', e.target.value)}
              placeholder="Describe what you want your project to achieve..."
            />
          </label>

          <button className="generate-button" disabled={loading}>
            {loading ? 'Generating Problem Statement...' : 'Generate Problem Statement'}
          </button>
        </form>

        {/* RESULTS PANE */}
        <section className="results-pane">
          {loading ? (
            <div className="loading-ideas">
              <div className="pulse-orb">✦</div>
              <h2>Analyzing your project context</h2>
              <p>Structuring problem statement, key challenges, action objectives, and outcomes.</p>
            </div>
          ) : !result ? (
            <div className="empty-mentor">
              <div>✦</div>
              <h2>Your Structured Problem Statement Will Appear Here</h2>
              <p>Fill out the required project idea and pain point details on the left and click Generate.</p>
            </div>
          ) : (
            <div className="ps-output-wrapper">
              <div className="results-heading">
                <div>
                  <p className="eyebrow">GENERATED SPECIFICATION</p>
                  <h2>{result.projectTitle}</h2>
                </div>
                <div className="ps-meta-tags">
                  <span className="project-status in-progress">{result.domain}</span>
                  <span className="project-status">{result.targetUsers}</span>
                </div>
              </div>

              {/* REFINEMENT OPTIONS */}
              <div className="refinement-bar">
                <span className="muted-label">Refine Style:</span>
                <div className="select-chips">
                  {refinementOptions.map((opt) => (
                    <button
                      type="button"
                      key={opt.value}
                      className={form.refinementOption === opt.value ? 'selected' : ''}
                      onClick={() => handleRefinementChange(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ps-cards-stack">
                {/* PROBLEM STATEMENT CARD */}
                <article className="idea-card ps-card">
                  <div>
                    <span className="difficulty">01. PROBLEM STATEMENT</span>
                    <h3>Core Problem Statement</h3>
                    <p className="ps-body">{result.problemStatement}</p>
                  </div>
                </article>

                {/* KEY PROBLEMS CARD */}
                <article className="idea-card ps-card">
                  <div>
                    <span className="difficulty">02. KEY PROBLEMS IDENTIFIED</span>
                    <h3>Specific Friction & Bottlenecks</h3>
                    <ul>
                      {result.keyProblems.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </article>

                {/* OBJECTIVES CARD */}
                <article className="idea-card ps-card">
                  <div>
                    <span className="difficulty">03. PROJECT OBJECTIVES</span>
                    <h3>Actionable Goals</h3>
                    <ul>
                      {result.objectives.map((item, idx) => (
                        <li key={idx}><strong>{idx + 1}.</strong> {item}</li>
                      ))}
                    </ul>
                  </div>
                </article>

                {/* PROPOSED SOLUTION CARD */}
                <article className="idea-card ps-card">
                  <div>
                    <span className="difficulty">04. PROPOSED SOLUTION</span>
                    <h3>Architectural Approach</h3>
                    <p className="ps-body">{result.proposedSolution}</p>
                  </div>
                </article>

                {/* EXPECTED OUTCOME CARD */}
                <article className="idea-card ps-card">
                  <div>
                    <span className="difficulty">05. EXPECTED OUTCOME</span>
                    <h3>Impact & Deliverables</h3>
                    <p className="ps-body">{result.expectedOutcome}</p>
                  </div>
                </article>
              </div>

              <div className="ps-action-buttons">
                <button
                  type="button"
                  className="primary-action"
                  onClick={(e) => handleGenerate(e)}
                  disabled={loading}
                >
                  Regenerate
                </button>

                <button
                  type="button"
                  className="text-button ps-download-btn"
                  onClick={downloadReport}
                >
                  📥 Download Document (.txt)
                </button>
              </div>
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
