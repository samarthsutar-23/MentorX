import { useEffect, useRef } from 'react';
import Loader from './Loader';

const COMPARE_COLUMNS = [
  ['title', 'Paper'],
  ['publicationYear', 'Year'],
  ['domain', 'Domain'],
  ['methodology', 'Methodology'],
  ['dataset', 'Dataset'],
  ['keyFindings', 'Key finding'],
  ['limitations', 'Limitation'],
  ['relevanceToProject', 'Relevance']
];

export default function AnalysisModal({ mode, analyses, loading, error, onClose }) {
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!mode) return undefined;
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    closeButtonRef.current?.focus();
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [mode, onClose]);

  if (!mode) return null;
  const isCompare = mode === 'compare';

  return (
    <div className="modal-backdrop research-print-backdrop" onClick={onClose} role="presentation">
      <section
        className={`analysis-modal research-print-report${isCompare ? ' analysis-modal-wide' : ''}`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="analysis-title"
      >
        <header>
          <div>
            <p className="eyebrow">{isCompare ? 'COMPARE PAPERS' : 'LITERATURE REVIEW SUMMARY'}</p>
            <h2 id="analysis-title">{isCompare ? 'Side-by-side comparison' : 'Summaries from retrieved abstracts'}</h2>
            <p className="paper-meta">
              This analysis is based on the available abstract and metadata. The full papers were not
              retrieved, so anything an abstract does not state is reported as unavailable rather than inferred.
            </p>
          </div>
          <div className="paper-modal-actions no-print">
            <button type="button" className="text-button" onClick={() => window.print()}>Print / save PDF</button>
            <button ref={closeButtonRef} type="button" className="text-button" onClick={onClose}>Close</button>
          </div>
        </header>

        {loading && <Loader compact title="Analyzing selected papers" steps={['Reading abstracts…', 'Comparing methods and findings…', 'Preparing the analysis…']} />}
        {error && <p className="alert error">{error}</p>}

        {!loading && !error && Array.isArray(analyses) && (
          isCompare ? (
            <div className="compare-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>{COMPARE_COLUMNS.map(([key, label]) => <th key={key}>{label}</th>)}</tr>
                </thead>
                <tbody>
                  {analyses.map((analysis, index) => (
                    <tr key={index}>
                      {COMPARE_COLUMNS.map(([key]) => (
                        <td key={key} className={key === 'title' ? 'compare-title-cell' : ''}>
                          {analysis[key] ?? 'Not available from retrieved metadata.'}
                        </td>
                      ))}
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
                  <p className="paper-meta">
                    {analysis.publicationYear || 'Year unknown'} · {analysis.source}
                    {typeof analysis.relevanceScore === 'number' ? ` · ${analysis.relevanceScore}% relevance estimate` : ''}
                  </p>

                  {analysis.basedOn === 'metadata' && (
                    <p className="analysis-warning">{analysis.note}</p>
                  )}

                  <dl className="analysis-fields">
                    <dt>Research objective</dt><dd>{analysis.objective}</dd>
                    <dt>Methodology</dt><dd>{analysis.methodology}</dd>
                    <dt>Dataset</dt><dd>{analysis.dataset}</dd>
                    <dt>Key findings</dt><dd>{analysis.keyFindings}</dd>
                    <dt>Limitations</dt><dd>{analysis.limitations}</dd>
                    <dt>Relevance to your project</dt><dd>{analysis.relevanceToProject}</dd>
                  </dl>

                  {analysis.basedOn === 'abstract' && <p className="paper-meta">{analysis.note}</p>}
                </section>
              ))}
            </div>
          )
        )}
      </section>
    </div>
  );
}
