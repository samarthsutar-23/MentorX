export default function AnalysisModal({ mode, analyses, loading, error, onClose }) {
  if (!mode) return null;
  const isCompare = mode === 'compare';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="analysis-modal" onClick={(event) => event.stopPropagation()} aria-labelledby="analysis-title">
        <header>
          <div>
            <p className="eyebrow">{isCompare ? 'COMPARE PAPERS' : 'LITERATURE REVIEW SUMMARY'}</p>
            <h2 id="analysis-title">{isCompare ? 'Side-by-side comparison' : 'Summaries from available abstracts'}</h2>
            <p className="paper-meta">Generated only from each paper's publicly available abstract/metadata. Nothing is fabricated beyond what a paper's abstract states.</p>
          </div>
          <button type="button" className="text-button" onClick={onClose}>Close</button>
        </header>

        {loading && <p className="paper-meta">Analyzing selected papers…</p>}
        {error && <p className="alert error">{error}</p>}

        {!loading && !error && analyses && (isCompare ? (
          <div className="compare-table-wrap">
            <table className="compare-table">
              <thead>
                <tr>
                  <th>Paper</th><th>Year</th><th>Domain</th><th>Methodology</th><th>Dataset</th><th>Key finding</th><th>Limitation</th><th>Relevance</th>
                </tr>
              </thead>
              <tbody>
                {analyses.map((analysis, index) => (
                  <tr key={index}>
                    <td>{analysis.title}</td>
                    <td>{analysis.year || '—'}</td>
                    <td>{analysis.domain}</td>
                    <td>{analysis.methodology}</td>
                    <td>{analysis.dataset}</td>
                    <td>{analysis.keyFindings}</td>
                    <td>{analysis.limitations}</td>
                    <td>{analysis.relevanceToProject}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="lit-review-list">
            {analyses.map((analysis, index) => (
              <section className="report-section" key={index}>
                <h3>{analysis.title}</h3>
                {!analysis.basedOnAbstractOnly && <p className="alert error" style={{ marginBottom: '.6rem' }}>{analysis.note}</p>}
                <p><b>Research objective:</b> {analysis.objective}</p>
                <p><b>Methodology:</b> {analysis.methodology}</p>
                <p><b>Key findings:</b> {analysis.keyFindings}</p>
                <p><b>Limitations:</b> {analysis.limitations}</p>
                <p><b>Relevance to your project:</b> {analysis.relevanceToProject}</p>
                {analysis.basedOnAbstractOnly && <p className="paper-meta">{analysis.note}</p>}
              </section>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
