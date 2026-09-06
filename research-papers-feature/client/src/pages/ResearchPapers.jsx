import { useEffect, useState } from 'react';
import api from '../services/api';
import Alert from '../components/Alert';
import PaperCard from '../components/PaperCard';
import PaperDetailModal from '../components/PaperDetailModal';
import AnalysisModal from '../components/AnalysisModal';
import { THEME_OPTIONS, useTheme } from '../context/ThemeContext';

const yearRangeOptions = [
  { label: 'Any year', value: 'any' },
  { label: 'Last 1 year', value: '1' },
  { label: 'Last 3 years', value: '3' },
  { label: 'Last 5 years', value: '5' },
  { label: 'Custom range', value: 'custom' }
];
const researchTypeOptions = [
  { label: 'Any', value: 'any' },
  { label: 'Journal', value: 'journal' },
  { label: 'Conference', value: 'conference' },
  { label: 'Preprint', value: 'preprint' },
  { label: 'Review Paper', value: 'review' }
];
const limitOptions = [5, 10, 15, 20];
const currentYear = new Date().getFullYear();

const initialManual = {
  projectTitle: '', projectDescription: '', problemStatement: '', domain: '',
  projectObjectives: '', technologyStack: '', keywords: '', researchArea: '', additionalRequirements: ''
};
const initialFilters = { yearOption: 'any', yearFrom: '', yearTo: '', researchType: 'any', minRelevanceScore: 0, openAccessOnly: false, limit: 10, domainFilter: '' };

export default function ResearchPapers() {
  const { theme, setTheme } = useTheme();

  const [tab, setTab] = useState('search'); // 'search' | 'saved'
  const [source, setSource] = useState('saved-project'); // 'saved-project' | 'manual'
  const [savedProjects, setSavedProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [manual, setManual] = useState(initialManual);
  const [filters, setFilters] = useState(initialFilters);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [result, setResult] = useState(null); // { project, papers, meta }

  const [savedPapers, setSavedPapers] = useState([]);
  const [savedLoading, setSavedLoading] = useState(false);

  const [detailPaper, setDetailPaper] = useState(null);
  const [selectedForAnalysis, setSelectedForAnalysis] = useState([]);
  const [analysisMode, setAnalysisMode] = useState(null); // null | 'compare' | 'review'
  const [analysisData, setAnalysisData] = useState(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState('');

  useEffect(() => {
    api.get('/ai/project-ideas/saved').then(({ data }) => setSavedProjects(data.ideas || [])).catch(() => setSavedProjects([]));
  }, []);

  const loadSavedPapers = () => {
    setSavedLoading(true);
    api.get('/research-papers/saved').then(({ data }) => setSavedPapers(data.papers || [])).catch(() => setSavedPapers([])).finally(() => setSavedLoading(false));
  };
  useEffect(() => { if (tab === 'saved') loadSavedPapers(); }, [tab]);

  const updateManual = (key, value) => setManual((prev) => ({ ...prev, [key]: value }));
  const updateFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));

  const buildRequestBody = () => {
    const body = { limit: filters.limit, researchType: filters.researchType, openAccessOnly: filters.openAccessOnly, minRelevanceScore: Number(filters.minRelevanceScore) || 0 };
    if (filters.domainFilter.trim()) body.domainFilter = filters.domainFilter.trim();

    if (filters.yearOption === 'custom') {
      if (filters.yearFrom) body.yearFrom = Number(filters.yearFrom);
      if (filters.yearTo) body.yearTo = Number(filters.yearTo);
    } else if (filters.yearOption !== 'any') {
      body.yearFrom = currentYear - Number(filters.yearOption);
      body.yearTo = currentYear;
    }

    if (source === 'saved-project') {
      if (!selectedProjectId) throw new Error('Choose a saved project first.');
      body.projectId = selectedProjectId;
    } else {
      if (!manual.projectTitle.trim() || !manual.projectDescription.trim()) throw new Error('Project title and description are required.');
      body.projectTitle = manual.projectTitle;
      body.projectDescription = manual.projectDescription;
      body.problemStatement = manual.problemStatement;
      body.domain = manual.domain;
      body.projectObjectives = manual.projectObjectives;
      body.technologyStack = manual.technologyStack.split(',').map((t) => t.trim()).filter(Boolean);
      body.keywords = manual.keywords.split(',').map((t) => t.trim()).filter(Boolean);
      body.researchArea = manual.researchArea;
      body.additionalRequirements = manual.additionalRequirements;
    }
    return body;
  };

  const search = async (event) => {
    event.preventDefault();
    setError(''); setSuccess(''); setSelectedForAnalysis([]);
    let body;
    try { body = buildRequestBody(); } catch (err) { setError(err.message); return; }
    setLoading(true); setResult(null);
    try {
      const { data } = await api.post('/ai/research-papers', body);
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to find research papers right now.');
    } finally { setLoading(false); }
  };

  const currentProjectContext = () => {
    if (source === 'saved-project') {
      const idea = savedProjects.find((p) => p._id === selectedProjectId);
      return idea ? { title: idea.title, description: idea.description, problem: idea.problem, domain: idea.domain, objectives: idea.expectedOutcome, technologyStack: idea.technologyStack, keywords: idea.keyFeatures } : {};
    }
    return { title: manual.projectTitle, description: manual.projectDescription, problem: manual.problemStatement, domain: manual.domain, objectives: manual.projectObjectives, technologyStack: manual.technologyStack.split(',').map((t) => t.trim()).filter(Boolean), keywords: manual.keywords.split(',').map((t) => t.trim()).filter(Boolean) };
  };

  const savePaper = async (paper) => {
    setError(''); setSuccess('');
    try {
      const payload = { ...paper, projectId: source === 'saved-project' ? selectedProjectId : undefined, publicationYear: paper.year || paper.publicationYear };
      const { data } = await api.post('/research-papers/save', payload);
      setSuccess(data.message);
      setSavedPapers((prev) => [data.paper, ...prev.filter((p) => p._id !== data.paper._id)]);
    } catch (err) { setError(err.response?.data?.message || 'Unable to save this paper.'); }
  };

  const removeSavedPaper = async (paper) => {
    try {
      await api.delete(`/research-papers/${paper._id}`);
      setSavedPapers((prev) => prev.filter((p) => p._id !== paper._id));
    } catch (err) { setError(err.response?.data?.message || 'Unable to remove this paper.'); }
  };

  const isPaperSaved = (paper) => savedPapers.some((p) => (paper.doi && p.doi === paper.doi) || p.title === paper.title);

  const toggleForAnalysis = (paper) => setSelectedForAnalysis((prev) =>
    prev.some((p) => p.title === paper.title) ? prev.filter((p) => p.title !== paper.title) : [...prev, paper]
  );

  const runAnalysis = async (mode) => {
    if (mode === 'compare' && selectedForAnalysis.length < 2) return setError('Select at least two papers to compare.');
    if (mode === 'review' && selectedForAnalysis.length < 1) return setError('Select at least one paper to summarize.');
    setError(''); setAnalysisMode(mode); setAnalysisData(null); setAnalysisError(''); setAnalysisLoading(true);
    try {
      const { data } = await api.post('/ai/research-papers/analyze', { papers: selectedForAnalysis, project: currentProjectContext() });
      setAnalysisData(data.analyses);
    } catch (err) { setAnalysisError(err.response?.data?.message || 'Unable to analyze the selected papers.'); }
    finally { setAnalysisLoading(false); }
  };

  const broadenSearch = () => { setFilters({ ...filters, yearOption: 'any', minRelevanceScore: 0, openAccessOnly: false }); };

  return (
    <main className="mentor-page research-page">
      <header className="mentor-hero">
        <div>
          <p className="eyebrow">RESEARCH PAPER RECOMMENDATIONS</p>
          <h1>Find papers that fit your project.</h1>
          <p>Real papers from Semantic Scholar, arXiv, and Crossref — ranked for relevance to your project, never invented.</p>
        </div>
        <div className="mentor-header-tools">
          <select className="mentor-theme-select" value={theme} onChange={(event) => setTheme(event.target.value)} aria-label="Choose appearance theme">
            {THEME_OPTIONS.map((option) => <option value={option.value} key={option.value}>{option.icon} {option.label}</option>)}
          </select>
        </div>
      </header>

      <Alert error={error} success={success} />

      <div className="research-tabs">
        <button type="button" className={tab === 'search' ? 'active' : ''} onClick={() => setTab('search')}>Search papers</button>
        <button type="button" className={tab === 'saved' ? 'active' : ''} onClick={() => setTab('saved')}>Saved papers {savedPapers.length ? `(${savedPapers.length})` : ''}</button>
      </div>

      {tab === 'search' ? (
        <section className="mentor-grid">
          <form className="mentor-form" onSubmit={search}>
            <div className="form-heading"><h2>Select your project</h2><p>Choose a saved project or describe one manually.</p></div>

            <div className="research-source-toggle">
              <button type="button" className={source === 'saved-project' ? 'selected' : ''} onClick={() => setSource('saved-project')}>Use a saved project</button>
              <button type="button" className={source === 'manual' ? 'selected' : ''} onClick={() => setSource('manual')}>Enter details manually</button>
            </div>

            {source === 'saved-project' ? (
              <label>Saved projects
                <select value={selectedProjectId} onChange={(event) => setSelectedProjectId(event.target.value)}>
                  <option value="">Choose a saved project…</option>
                  {savedProjects.map((idea) => <option key={idea._id} value={idea._id}>{idea.title}</option>)}
                </select>
                {!savedProjects.length && <span>You have no saved project ideas yet. Generate and save one from the AI Project Mentor, or enter details manually.</span>}
              </label>
            ) : (
              <>
                <label>Project title<input value={manual.projectTitle} maxLength={200} onChange={(event) => updateManual('projectTitle', event.target.value)} placeholder="e.g. AI-based Student Performance Predictor" /></label>
                <label>Project description<textarea value={manual.projectDescription} maxLength={2000} onChange={(event) => updateManual('projectDescription', event.target.value)} placeholder="What does the project do?" /></label>
                <label>Problem statement<textarea value={manual.problemStatement} maxLength={2000} onChange={(event) => updateManual('problemStatement', event.target.value)} placeholder="What problem does it solve?" /></label>
                <div className="form-pair">
                  <label>Domain<input value={manual.domain} onChange={(event) => updateManual('domain', event.target.value)} placeholder="e.g. Education" /></label>
                  <label>Research area<input value={manual.researchArea} onChange={(event) => updateManual('researchArea', event.target.value)} placeholder="e.g. Educational Data Mining" /></label>
                </div>
                <label>Project objectives<textarea value={manual.projectObjectives} maxLength={1000} onChange={(event) => updateManual('projectObjectives', event.target.value)} placeholder="What is the project trying to achieve?" /></label>
                <label>Technology stack <span>Comma-separated</span><input value={manual.technologyStack} onChange={(event) => updateManual('technologyStack', event.target.value)} placeholder="Python, TensorFlow, React" /></label>
                <label>Keywords <span>Comma-separated</span><input value={manual.keywords} onChange={(event) => updateManual('keywords', event.target.value)} placeholder="student performance, early warning system" /></label>
                <label>Additional research requirements <span>Optional</span><textarea value={manual.additionalRequirements} maxLength={1000} onChange={(event) => updateManual('additionalRequirements', event.target.value)} /></label>
              </>
            )}

            <div className="form-heading"><h2>Filters</h2></div>
            <div className="form-pair">
              <label>Publication year
                <select value={filters.yearOption} onChange={(event) => updateFilter('yearOption', event.target.value)}>
                  {yearRangeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label>Research type
                <select value={filters.researchType} onChange={(event) => updateFilter('researchType', event.target.value)}>
                  {researchTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            </div>
            {filters.yearOption === 'custom' && (
              <div className="form-pair">
                <label>From year<input type="number" value={filters.yearFrom} onChange={(event) => updateFilter('yearFrom', event.target.value)} placeholder="2018" /></label>
                <label>To year<input type="number" value={filters.yearTo} onChange={(event) => updateFilter('yearTo', event.target.value)} placeholder={String(currentYear)} /></label>
              </div>
            )}
            <div className="form-pair">
              <label>Domain filter <span>Optional</span><input value={filters.domainFilter} onChange={(event) => updateFilter('domainFilter', event.target.value)} placeholder="Narrow or override the domain" /></label>
              <label>Number of papers
                <select value={filters.limit} onChange={(event) => updateFilter('limit', Number(event.target.value))}>
                  {limitOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
            </div>
            <label>Minimum relevance score: {filters.minRelevanceScore}%
              <input type="range" min="0" max="90" step="10" value={filters.minRelevanceScore} onChange={(event) => updateFilter('minRelevanceScore', event.target.value)} />
            </label>
            <label className="research-checkbox"><input type="checkbox" checked={filters.openAccessOnly} onChange={(event) => updateFilter('openAccessOnly', event.target.checked)} /> Open access only</label>

            <button className="generate-button" disabled={loading}>{loading ? 'Finding research papers related to your project…' : 'Search papers'}</button>
          </form>

          <section className="results-pane">
            {loading ? (
              <div className="loading-ideas"><div className="pulse-orb">✦</div><h2>Finding research papers related to your project…</h2><p>Searching Semantic Scholar, Crossref, and arXiv, then ranking by relevance.</p></div>
            ) : !result ? (
              <div className="empty-mentor"><div>✦</div><h2>Your recommended papers will appear here</h2><p>Choose or describe a project, set your filters, and search.</p></div>
            ) : !result.papers.length ? (
              <div className="empty-mentor">
                <div>✦</div>
                <h2>No highly relevant papers were found.</h2>
                <p>Try broader keywords or a wider publication year range.</p>
                <button type="button" className="text-button" onClick={broadenSearch}>Broaden search</button>
              </div>
            ) : (
              <>
                <div className="results-heading">
                  <div><p className="eyebrow">RECOMMENDED PAPERS</p><h2>{result.project?.title || 'Your project'}</h2></div>
                  <p>{result.papers.length} papers · {result.meta?.relevanceScoreNote}</p>
                </div>

                {selectedForAnalysis.length > 0 && (
                  <div className="research-analysis-bar">
                    <span>{selectedForAnalysis.length} selected</span>
                    <button type="button" onClick={() => runAnalysis('review')}>Generate literature review summary</button>
                    <button type="button" onClick={() => runAnalysis('compare')} disabled={selectedForAnalysis.length < 2}>Compare papers</button>
                    <button type="button" className="text-button" onClick={() => setSelectedForAnalysis([])}>Clear selection</button>
                  </div>
                )}

                <div className="paper-cards">
                  {result.papers.map((paper) => (
                    <PaperCard
                      key={`${paper.doi || paper.title}`}
                      paper={paper}
                      isSaved={isPaperSaved(paper)}
                      isSelected={selectedForAnalysis.some((p) => p.title === paper.title)}
                      onViewDetails={setDetailPaper}
                      onSave={savePaper}
                      onToggleCompare={toggleForAnalysis}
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
            <div className="empty-mentor"><div>✦</div><h2>No saved papers yet</h2><p>Search for papers and save the ones you want to keep.</p></div>
          ) : (
            <div className="paper-cards">
              {savedPapers.map((paper) => (
                <PaperCard key={paper._id} paper={paper} isSaved onViewDetails={setDetailPaper} onRemove={removeSavedPaper} />
              ))}
            </div>
          )}
        </section>
      )}

      <PaperDetailModal paper={detailPaper} isSaved={detailPaper ? isPaperSaved(detailPaper) : false} onClose={() => setDetailPaper(null)} onSave={tab === 'search' ? savePaper : null} />
      <AnalysisModal mode={analysisMode} analyses={analysisData} loading={analysisLoading} error={analysisError} onClose={() => setAnalysisMode(null)} />
    </main>
  );
}
