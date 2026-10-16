import { useEffect, useRef } from 'react';

const TYPE_LABELS = {
  journal: 'Journal article', conference: 'Conference paper', preprint: 'Preprint',
  review: 'Review', survey: 'Survey', dataset: 'Dataset paper', other: 'Not specified'
};

const BREAKDOWN_LABELS = [
  ['topic', 'Topic'],
  ['problem', 'Problem'],
  ['domain', 'Domain'],
  ['method', 'Method / technology'],
  ['keywords', 'Keywords'],
  ['objective', 'Objectives'],
  ['recency', 'Recency']
];

const openAccessLabel = (value) => {
  if (value === true) return 'Yes';
  if (value === false) return 'No';
  return 'Not reported by the source';
};

export default function PaperDetailModal({ paper, isSaved, onClose, onSave }) {
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!paper) return undefined;
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    closeButtonRef.current?.focus();
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [paper, onClose]);

  if (!paper) return null;
  const authors = (paper.authors || []).join(', ') || 'Authors unavailable';
  const breakdown = paper.scoreBreakdown || null;

  return (
    <div className="modal-backdrop research-print-backdrop" onClick={onClose} role="presentation">
      <section
        className="paper-detail-modal research-print-report"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="paper-detail-title"
      >
        <header>
          <div>
            <p className="eyebrow">PAPER DETAILS</p>
            <h2 id="paper-detail-title">{paper.title}</h2>
            <p className="paper-meta">{authors}</p>
          </div>
          <div className="paper-modal-actions no-print">
            <button type="button" className="text-button" onClick={() => window.print()}>Print / save PDF</button>
            <button ref={closeButtonRef} type="button" className="text-button" onClick={onClose}>Close</button>
          </div>
        </header>

        <div className="paper-detail-grid">
          <span><b>Year</b>{paper.publicationYear || 'Not reported'}</span>
          <span><b>Source</b>{paper.source || 'Unknown'}</span>
          <span><b>Research type</b>{TYPE_LABELS[paper.researchType] || 'Not specified'}</span>
          <span><b>Journal</b>{paper.journal || 'Not applicable'}</span>
          <span><b>Conference</b>{paper.conference || 'Not applicable'}</span>
          <span><b>DOI</b>{paper.doi || 'Not available'}</span>
          <span><b>Open access</b>{openAccessLabel(paper.openAccess)}</span>
          <span>
            <b>Citations</b>
            {typeof paper.citationCount === 'number' ? paper.citationCount : 'Not reported'}
          </span>
          <span>
            <b>Relevance</b>
            {typeof paper.relevanceScore === 'number' ? `${paper.relevanceScore}%` : 'Not scored'}
          </span>
        </div>

        {typeof paper.citationCount === 'number' && (
          <p className="paper-meta">Citation count is shown as an additional reference signal only.</p>
        )}

        <section className="report-section">
          <h3>Abstract</h3>
          <p>{paper.abstract || 'No abstract was returned by the source for this paper.'}</p>
        </section>

        {breakdown && (
          <section className="report-section">
            <h3>Score breakdown</h3>
            <p className="paper-meta">
              An AI-based relevance estimate from this application, not a scientific measurement.
              Components are weighted points that add up to the total.
            </p>
            <ul className="score-breakdown">
              {BREAKDOWN_LABELS.filter(([key]) => typeof breakdown[key] === 'number').map(([key, label]) => (
                <li key={key}>
                  <span>{label}</span>
                  <span className="score-bar" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, breakdown[key] * 3)}%` }} />
                  </span>
                  <b>{breakdown[key]}</b>
                </li>
              ))}
              <li className="score-total">
                <span>Total</span><span /><b>{paper.relevanceScore}</b>
              </li>
            </ul>
          </section>
        )}

        {paper.relevanceExplanation && (
          <section className="report-section">
            <h3>Why this paper is relevant</h3>
            <p>{paper.relevanceExplanation}</p>
          </section>
        )}

        {Array.isArray(paper.projectBenefits) && paper.projectBenefits.length > 0 && (
          <section className="report-section">
            <h3>How this paper can help</h3>
            <ul>{paper.projectBenefits.map((benefit, index) => <li key={index}>{benefit}</li>)}</ul>
          </section>
        )}

        {Array.isArray(paper.keywords) && paper.keywords.length > 0 && (
          <section className="report-section">
            <h3>Subject terms from the source</h3>
            <div className="chips">{paper.keywords.map((word) => <span key={word}>{word}</span>)}</div>
          </section>
        )}

        {Array.isArray(paper.matchedTerms) && paper.matchedTerms.length > 0 && (
          <section className="report-section">
            <h3>Terms shared with your project</h3>
            <div className="chips">{paper.matchedTerms.map((word) => <span key={word}>{word}</span>)}</div>
          </section>
        )}

        <div className="paper-detail-actions">
          {paper.paperUrl && (
            <a className="primary-action" href={paper.paperUrl} target="_blank" rel="noopener noreferrer">Open paper</a>
          )}
          {paper.pdfUrl && (
            <a className="text-button" href={paper.pdfUrl} target="_blank" rel="noopener noreferrer">Open PDF</a>
          )}
          {onSave && (
            <button type="button" disabled={isSaved} onClick={() => onSave(paper)}>
              {isSaved ? 'Saved' : 'Save paper'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
