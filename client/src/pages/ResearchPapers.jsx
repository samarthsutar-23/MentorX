import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import Alert from '../components/Alert';
import PaperCard from '../components/PaperCard';
import PaperDetailModal from '../components/PaperDetailModal';
import AnalysisModal from '../components/AnalysisModal';
import { THEME_OPTIONS, useTheme } from '../context/ThemeContext';


const CURRENT_YEAR = new Date().getFullYear();

const YEAR_OPTIONS = [
  { label: 'Any year', value: 'any' },
  { label: 'Last 1 year', value: '1' },
  { label: 'Last 3 years', value: '3' },
  { label: 'Last 5 years', value: '5' },
  { label: 'Custom range', value: 'custom' }
];
const RESEARCH_TYPES = [
  { label: 'Any', value: 'any' },
  { label: 'Journal', value: 'journal' },
  { label: 'Conference', value: 'conference' },
  { label: 'Preprint', value: 'preprint' },
  { label: 'Review', value: 'review' },
  { label: 'Survey', value: 'survey' },
  { label: 'Dataset paper', value: 'dataset' }
];
const LIMITS = [5, 10, 15, 20];

const EMPTY_MANUAL = {
  projectTitle: '', projectDescription: '', problemStatement: '', domain: '', researchArea: '',
  projectObjectives: '', targetUsers: '', technologyStack: '', requiredSkills: '',
  keyFeatures: '', keywords: '', additionalRequirements: ''
};
const DEFAULT_FILTERS = {
  yearOption: 'any', yearFrom: '', yearTo: '', researchType: 'any',
  minRelevanceScore: 0, openAccessOnly: false, limit: 10, domainFilter: ''
};

const toList = (value) => value.split(',').map((item) => item.trim()).filter(Boolean);
const paperKey = (paper) => paper.doi || paper.externalId || paper.paperUrl || paper.title;

export default function ResearchPapers() {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();

  const [tab, setTab] = useState('search');
  const [mode, setMode] = useState('saved-project');
  const [savedProjects, setSavedProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [manual, setManual] = useState(EMPTY_MANUAL);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [fieldErrors, setFieldErrors] = useState({});

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [result, setResult] = useState(null);

  const [savedPapers, setSavedPapers] = useState([]);
  const [savedLoading, setSavedLoading] = useState(false);

  const [detailPaper, setDetailPaper] = useState(null);
  const [selection, setSelection] = useState([]);
  const [analysisMode, setAnalysisMode] = useState(null);
  const [analysisData, setAnalysisData] = useState(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/ai/project-ideas/saved')
      .then(({ data }) => { if (active) setSavedProjects(data.ideas || []); })
      .catch(() => { if (active) setSavedProjects([]); })
      .finally(() => { if (active) setProjectsLoading(false); });
    return () => { active = false; };
  }, []);

  const loadSavedPapers = useCallback(() => {
    setSavedLoading(true);
    api.get('/research-papers/saved')
      .then(({ data }) => setSavedPapers(data.papers || []))
      .catch(() => setSavedPapers([]))
      .finally(() => setSavedLoading(false));
  }, []);
  useEffect(() => { loadSavedPapers(); }, [loadSavedPapers]);

  const updateManual = (key, value) => {
    setManual((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) setFieldErrors((prev) => ({ ...prev, [key]: '' }));
  };
  const updateFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));

  // Mirrors the backend rules for faster feedback. The backend validates
  // independently and remains the authority.
  const validate = (candidate = filters) => {
    const errors = {};
    if (mode === 'saved-project') {
      if (!selectedProjectId) errors.selectedProjectId = 'Choose one of your saved projects.';
    } else {
      if (!manual.projectTitle.trim()) errors.projectTitle = 'Project title is required.';
      else if (manual.projectTitle.trim().length < 4) errors.projectTitle = 'Project title is too short.';
      if (!manual.projectDescription.trim()) errors.projectDescription = 'Project description is required.';
      else if (manual.projectDescription.trim().length < 25) errors.projectDescription = 'Add more detail so results are project-specific (at least 25 characters).';
    }
    if (candidate.yearOption === 'custom') {
      const from = Number(candidate.yearFrom);
      const to = Number(candidate.yearTo);
      if (candidate.yearFrom && (from < 1900 || from > CURRENT_YEAR + 1)) errors.yearFrom = `Enter a year between 1900 and ${CURRENT_YEAR + 1}.`;
      if (candidate.yearTo && (to < 1900 || to > CURRENT_YEAR + 1)) errors.yearTo = `Enter a year between 1900 and ${CURRENT_YEAR + 1}.`;
      if (candidate.yearFrom && candidate.yearTo && from > to) errors.yearFrom = 'Start year must not be after the end year.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const buildBody = (candidate) => {
    const body = {
      limit: candidate.limit,
      researchType: candidate.researchType,
      openAccessOnly: candidate.openAccessOnly,
      minRelevanceScore: Number(candidate.minRelevanceScore) || 0
    };
    if (candidate.domainFilter.trim()) body.domainFilter = candidate.domainFilter.trim();

    if (candidate.yearOption === 'custom') {
      if (candidate.yearFrom) body.yearFrom = Number(candidate.yearFrom);
      if (candidate.yearTo) body.yearTo = Number(candidate.yearTo);
    } else if (candidate.yearOption !== 'any') {
      body.yearFrom = CURRENT_YEAR - Number(candidate.yearOption);
      body.yearTo = CURRENT_YEAR;
    }

    if (mode === 'saved-project') {
      body.projectId = selectedProjectId;
    } else {
      Object.assign(body, {
        projectTitle: manual.projectTitle.trim(),
        projectDescription: manual.projectDescription.trim(),
        problemStatement: manual.problemStatement.trim(),
        domain: manual.domain.trim(),
        researchArea: manual.researchArea.trim(),
        projectObjectives: manual.projectObjectives.trim(),
        additionalRequirements: manual.additionalRequirements.trim(),
        targetUsers: toList(manual.targetUsers),
        technologyStack: toList(manual.technologyStack),
        requiredSkills: toList(manual.requiredSkills),
        keyFeatures: toList(manual.keyFeatures),
        keywords: toList(manual.keywords)
      });
    }
    return body;
  };

  /**
   * Runs a search against an explicit filter set. Taking the filters as an
   * argument is what lets "Broaden search" widen them and immediately re-run
   * with the new values, rather than relying on state that has not committed
   * yet and leaving the user to press Search again.
   */
  const runSearch = async (candidate) => {
    setError(''); setSuccess(''); setSelection([]);
    if (!validate(candidate)) return;

    setLoading(true); setResult(null);
    try {
      const { data } = await api.post('/research-papers/recommend', buildBody(candidate));
      setResult(data);
    } catch (err) {
      const response = err.response?.data;
      if (response?.errors) setFieldErrors(response.errors);
      setError(response?.message || 'Could not search for papers right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const submitSearch = (event) => {
    event.preventDefault();
    runSearch(filters);
  };

  const broadenSearch = () => {
    const widened = {
      ...filters,
      yearOption: 'any', yearFrom: '', yearTo: '',
      researchType: 'any', minRelevanceScore: 0, openAccessOnly: false
    };
    setFilters(widened);
    setSuccess('Filters widened — searching again.');
    runSearch(widened);
  };

  // Project context sent with an analysis request so relevance text can refer
  // to the project. Uses the real ProjectIdea field names for saved mode.
  const projectContext = useMemo(() => {
    if (mode === 'saved-project') {
      const idea = savedProjects.find((item) => item._id === selectedProjectId);
      if (!idea) return {};
      return {
        title: idea.title, description: idea.description, problem: idea.problem,
        solution: idea.solution, domain: idea.domain, expectedOutcome: idea.expectedOutcome,
        targetUsers: idea.targetUsers, technologyStack: idea.technologyStack,
        requiredSkills: idea.requiredSkills, keyFeatures: idea.keyFeatures
      };
    }
    return {
      title: manual.projectTitle, description: manual.projectDescription,
      problem: manual.problemStatement, domain: manual.domain,
      researchArea: manual.researchArea, objectives: manual.projectObjectives,
      targetUsers: toList(manual.targetUsers), technologyStack: toList(manual.technologyStack),
      requiredSkills: toList(manual.requiredSkills), keyFeatures: toList(manual.keyFeatures),
      keywords: toList(manual.keywords)
    };
  }, [mode, savedProjects, selectedProjectId, manual]);

  const savePaper = async (paper) => {
    setError(''); setSuccess('');
    try {
      const { data } = await api.post('/research-papers/save', {
        ...paper,
        projectId: mode === 'saved-project' ? selectedProjectId : undefined
      });
      setSuccess(data.message);
      setSavedPapers((prev) => [data.paper, ...prev.filter((item) => item._id !== data.paper._id)]);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save that paper.');
    }
  };

  const removePaper = async (paper) => {
    setError(''); setSuccess('');
    try {
      await api.delete(`/research-papers/${paper._id}`);
      setSavedPapers((prev) => prev.filter((item) => item._id !== paper._id));
      setSelection((prev) => prev.filter((item) => item._id !== paper._id));
      setSuccess('Paper removed from your saved list.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not remove that paper.');
    }
  };

  const isSaved = (paper) => savedPapers.some((item) =>
    (paper.doi && item.doi && item.doi === paper.doi)
    || (paper.externalId && item.externalId && item.externalId === paper.externalId)
    || item.title === paper.title);

  const toggleSelection = (paper) => setSelection((prev) =>
    prev.some((item) => paperKey(item) === paperKey(paper))
      ? prev.filter((item) => paperKey(item) !== paperKey(paper))
      : [...prev, paper]);

  const runAnalysis = async (nextMode) => {
    if (nextMode === 'compare' && selection.length < 2) { setError('Select at least two papers to compare.'); return; }
    if (nextMode === 'review' && selection.length < 1) { setError('Select at least one paper to summarize.'); return; }

    setError(''); setAnalysisMode(nextMode); setAnalysisData(null);
    setAnalysisError(''); setAnalysisLoading(true);
    try {
      const { data } = await api.post('/research-papers/analyze', { papers: selection, project: projectContext });
      setAnalysisData(data.analyses);
    } catch (err) {
      setAnalysisError(err.response?.data?.message || 'Could not analyze the selected papers.');
    } finally {
      setAnalysisLoading(false);
    }
  };

  const field = (key, label, { hint, placeholder, rows } = {}) => (
    <label className={fieldErrors[key] ? 'has-error' : ''}>
      {label}{hint && <span>{hint}</span>}
      {rows
        ? <textarea rows={rows} value={manual[key]} placeholder={placeholder} onChange={(event) => updateManual(key, event.target.value)} />
        : <input value={manual[key]} placeholder={placeholder} onChange={(event) => updateManual(key, event.target.value)} />}
      {fieldErrors[key] && <em className="field-error">{fieldErrors[key]}</em>}
    </label>
  );

  const analysisBar = (
    <div className="research-analysis-bar">
      <span>{selection.length} selected</span>
      <button type="button" onClick={() => runAnalysis('review')}>Literature review summary</button>
      <button type="button" onClick={() => runAnalysis('compare')} disabled={selection.length < 2}>Compare papers</button>
      <button type="button" className="text-button" onClick={() => setSelection([])}>Clear</button>
    </div>
  );

  return (
    <main className="mentor-page research-page">
      <header className="mentor-hero">
        <div>
          <button type="button" className="mentor-back" onClick={() => navigate(-1)}>← Back</button>
          <p className="eyebrow">RESEARCH PAPER RECOMMENDATIONS</p>
          <h1>Find papers that match your project.</h1>
          <p>Real papers retrieved from OpenAlex, Semantic Scholar, arXiv, Crossref and PubMed.</p>
        </div>
        <div className="mentor-header-tools">
          <select className="mentor-theme-select" value={theme} onChange={(event) => setTheme(event.target.value)} aria-label="Choose appearance theme">
            {THEME_OPTIONS.map((option) => <option value={option.value} key={option.value}>{option.icon} {option.label}</option>)}
          </select>
        </div>
      </header>

      <Alert error={error} success={success} />

      <div className="research-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'search'} className={tab === 'search' ? 'active' : ''} onClick={() => setTab('search')}>Search papers</button>
        <button type="button" role="tab" aria-selected={tab === 'saved'} className={tab === 'saved' ? 'active' : ''} onClick={() => setTab('saved')}>
          Saved papers{savedPapers.length ? ` (${savedPapers.length})` : ''}
        </button>
      </div>

      {tab === 'search' ? (
        <section className="mentor-grid">
          <form className="mentor-form" onSubmit={submitSearch} noValidate>
            <div className="form-heading">
              <h2>Your project</h2>
              <p>Use a saved project or describe one here. Both work independently.</p>
            </div>

            <div className="research-source-toggle">
              <button type="button" className={mode === 'saved-project' ? 'selected' : ''} onClick={() => setMode('saved-project')}>Saved project</button>
              <button type="button" className={mode === 'manual' ? 'selected' : ''} onClick={() => setMode('manual')}>Enter manually</button>
            </div>

            {mode === 'saved-project' ? (
              <label className={fieldErrors.selectedProjectId ? 'has-error' : ''}>
                Saved projects
                <select value={selectedProjectId} onChange={(event) => { setSelectedProjectId(event.target.value); setFieldErrors((prev) => ({ ...prev, selectedProjectId: '' })); }}>
                  <option value="">{projectsLoading ? 'Loading your projects…' : 'Choose a saved project…'}</option>
                  {savedProjects.map((idea) => <option key={idea._id} value={idea._id}>{idea.title}</option>)}
                </select>
                {fieldErrors.selectedProjectId && <em className="field-error">{fieldErrors.selectedProjectId}</em>}
                {!projectsLoading && !savedProjects.length && (
                  <span>No saved projects yet. Switch to manual entry, or save an idea from the AI Project Mentor first.</span>
                )}
              </label>
            ) : (
              <>
                {field('projectTitle', 'Project title', { placeholder: 'AI-Based Labour Job Matching Platform' })}
                {field('projectDescription', 'Project description', { rows: 3, placeholder: 'What the project does and who it serves.' })}
                {field('problemStatement', 'Problem statement', { rows: 3, placeholder: 'Labourers struggle to find work matching their skills and availability.' })}
                <div className="form-pair">
                  {field('domain', 'Domain', { placeholder: 'Employment / Recommendation Systems' })}
                  {field('researchArea', 'Research area', { placeholder: 'Skill-based job matching' })}
                </div>
                {field('projectObjectives', 'Objectives', { rows: 2, placeholder: 'Match workers to jobs using skills, location and availability.' })}
                {field('targetUsers', 'Target users', { hint: 'Comma-separated', placeholder: 'Daily wage workers, small contractors' })}
                {field('technologyStack', 'Technology stack', { hint: 'Comma-separated', placeholder: 'Python, Machine Learning, Node.js' })}
                {field('requiredSkills', 'Required skills', { hint: 'Comma-separated', placeholder: 'Machine Learning, Data Analysis' })}
                {field('keyFeatures', 'Key features', { hint: 'Comma-separated', placeholder: 'Skill matching, availability calendar' })}
                {field('keywords', 'Research keywords', { hint: 'Comma-separated', placeholder: 'job recommendation, skill matching' })}
                {field('additionalRequirements', 'Additional research requirements', { hint: 'Optional', rows: 2 })}
              </>
            )}

            <div className="form-heading"><h2>Filters</h2></div>
            <div className="form-pair">
              <label>Publication year
                <select value={filters.yearOption} onChange={(event) => updateFilter('yearOption', event.target.value)}>
                  {YEAR_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label>Research type
                <select value={filters.researchType} onChange={(event) => updateFilter('researchType', event.target.value)}>
                  {RESEARCH_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            </div>

            {filters.yearOption === 'custom' && (
              <div className="form-pair">
                <label className={fieldErrors.yearFrom ? 'has-error' : ''}>From year
                  <input type="number" min="1900" max={CURRENT_YEAR + 1} value={filters.yearFrom} onChange={(event) => updateFilter('yearFrom', event.target.value)} placeholder="2018" />
                  {fieldErrors.yearFrom && <em className="field-error">{fieldErrors.yearFrom}</em>}
                </label>
                <label className={fieldErrors.yearTo ? 'has-error' : ''}>To year
                  <input type="number" min="1900" max={CURRENT_YEAR + 1} value={filters.yearTo} onChange={(event) => updateFilter('yearTo', event.target.value)} placeholder={String(CURRENT_YEAR)} />
                  {fieldErrors.yearTo && <em className="field-error">{fieldErrors.yearTo}</em>}
                </label>
              </div>
            )}

            <div className="form-pair">
              <label>Domain filter<span>Optional override</span>
                <input value={filters.domainFilter} onChange={(event) => updateFilter('domainFilter', event.target.value)} placeholder="Narrow the search domain" />
              </label>
              <label>Number of papers
                <select value={filters.limit} onChange={(event) => updateFilter('limit', Number(event.target.value))}>
                  {LIMITS.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
            </div>

            {/* Capped at 60 deliberately: scores are a relative estimate and
                strong matches commonly land in the 30-60 band, so a 90% floor
                would silently return nothing. */}
            <label>Minimum relevance: {filters.minRelevanceScore}%
              <span>Relative estimate — 0 shows everything ranked</span>
              <input type="range" min="0" max="60" step="10" value={filters.minRelevanceScore} onChange={(event) => updateFilter('minRelevanceScore', event.target.value)} />
            </label>
            <label className="research-checkbox">
              <input type="checkbox" checked={filters.openAccessOnly} onChange={(event) => updateFilter('openAccessOnly', event.target.checked)} />
              Open access only
              <span>Papers with unknown status are still shown</span>
            </label>

            <button className="generate-button" disabled={loading}>{loading ? 'Searching…' : 'Search papers'}</button>
          </form>

          <section className="results-pane">
            {loading ? (
              <div className="loading-ideas">
                <div className="pulse-orb">✦</div>
                <h2>Finding research papers related to your project…</h2>
                <p>Extracting research concepts, querying academic sources, then ranking by relevance.</p>
              </div>
            ) : !result ? (
              <div className="empty-mentor">
                <div>✦</div>
                <h2>Your recommended papers will appear here</h2>
                <p style={{ textAlign: "center", margin: "0 auto" }}>Pick or describe a project, set your filters, then search.</p>
              </div>
            ) : !result.papers.length ? (
              <div className="empty-mentor">
                <div>✦</div>
                <h2>No highly relevant papers were found.</h2>
                <p>Try broader keywords or a wider publication year range.</p>
                <div className="empty-actions">
                  <button type="button" onClick={broadenSearch}>Broaden search</button>
                  <button type="button" className="text-button" onClick={() => setMode('manual')}>Modify keywords</button>
                </div>
                {result.meta?.queriesUsed?.length > 0 && (
                  <p className="paper-meta">Queries tried: {result.meta.queriesUsed.join(' · ')}</p>
                )}
                {result.meta?.providersFailed?.length > 0 && (
                  <p className="paper-meta">Sources unavailable this time: {result.meta.providersFailed.join(', ')}</p>
                )}
              </div>
            ) : (
              <>
                <div className="results-heading">
                  <div>
                    <p className="eyebrow">RECOMMENDED PAPERS</p>
                    <h2>{result.project?.title || 'Your project'}</h2>
                  </div>
                  <p>{result.papers.length} papers · {result.meta?.relevanceScoreNote}</p>
                </div>

                {result.meta?.providersFailed?.length > 0 && (
                  <p className="provider-notice">
                    Showing results from the sources that responded. Unavailable this time: {result.meta.providersFailed.join(', ')}.
                  </p>
                )}

                {result.concepts?.researchTopics?.length > 0 && (
                  <details className="research-concepts">
                    <summary>
                      Search concepts used
                      <small>{result.concepts.generatedBy === 'gemini' ? 'AI-assisted' : 'derived from your project text'}</small>
                    </summary>
                    <div className="chips">{result.concepts.researchTopics.map((topic) => <span key={topic}>{topic}</span>)}</div>
                    {result.meta?.queriesUsed?.length > 0 && <p className="paper-meta">Queries: {result.meta.queriesUsed.join(' · ')}</p>}
                    {result.meta?.providersSucceeded?.length > 0 && <p className="paper-meta">Sources searched: {result.meta.providersSucceeded.join(', ')}</p>}
                    {result.meta?.providersSkipped?.length > 0 && <p className="paper-meta">Skipped: {result.meta.providersSkipped.join(', ')}</p>}
                  </details>
                )}

                {selection.length > 0 && analysisBar}

                <div className="paper-cards">
                  {result.papers.map((paper) => (
                    <PaperCard
                      key={paperKey(paper)}
                      paper={paper}
                      isSaved={isSaved(paper)}
                      isSelected={selection.some((item) => paperKey(item) === paperKey(paper))}
                      onViewDetails={setDetailPaper}
                      onSave={savePaper}
                      onToggleSelect={toggleSelection}
                    />
                  ))}
                </div>
              </>
            )}
          </section>
        </section>
      ) : (
        <section className="results-pane saved-papers-pane">
          {savedLoading ? (
            <p className="paper-meta">Loading your saved papers…</p>
          ) : !savedPapers.length ? (
            <div className="empty-mentor">
              <div>✦</div>
              <h2>No saved papers yet</h2>
              <p>Search for papers and save the ones worth keeping.</p>
            </div>
          ) : (
            <>
              {selection.length > 0 && analysisBar}
              <div className="paper-cards">
                {savedPapers.map((paper) => (
                  <PaperCard
                    key={paper._id}
                    paper={paper}
                    isSaved
                    isSelected={selection.some((item) => paperKey(item) === paperKey(paper))}
                    onViewDetails={setDetailPaper}
                    onToggleSelect={toggleSelection}
                    onRemove={removePaper}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <PaperDetailModal
        paper={detailPaper}
        isSaved={detailPaper ? isSaved(detailPaper) : false}
        onClose={() => setDetailPaper(null)}
        onSave={detailPaper && !detailPaper._id ? savePaper : null}
      />
      <AnalysisModal
        mode={analysisMode}
        analyses={analysisData}
        loading={analysisLoading}
        error={analysisError}
        onClose={() => setAnalysisMode(null)}
      />
    </main>
  );
}
