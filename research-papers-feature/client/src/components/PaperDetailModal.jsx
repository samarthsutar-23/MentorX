export default function PaperDetailModal({ paper, isSaved, onClose, onSave }) {
  if (!paper) return null;
  const authors = (paper.authors || []).join(', ') || 'Authors unavailable';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="paper-detail-modal" onClick={(event) => event.stopPropagation()} aria-labelledby="paper-detail-title">
        <header>
          <div>
            <p className="eyebrow">PAPER DETAILS</p>
            <h2 id="paper-detail-title">{paper.title}</h2>
            <p className="paper-meta">{authors}</p>
          </div>
          <button type="button" className="text-button" onClick={onClose}>Close</button>
        </header>

        <div className="paper-detail-grid">
          <span><b>Year</b>{paper.publicationYear || paper.year || 'Unknown'}</span>
          <span><b>Source</b>{paper.source}</span>
          <span><b>Venue</b>{paper.journal || paper.conference || 'Not specified'}</span>
          <span><b>DOI</b>{paper.doi || 'Not available'}</span>
          <span><b>Citations</b>{typeof paper.citationCount === 'number' ? paper.citationCount : 'Not available'}</span>
          <span><b>Relevance</b>{typeof paper.relevanceScore === 'number' ? `${paper.relevanceScore}% (AI-based estimate)` : 'Not scored'}</span>
        </div>

        <section className="report-section">
          <h3>Abstract</h3>
          <p>{paper.abstract || 'No abstract was returned by the source for this paper.'}</p>
        </section>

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
            <h3>Matching keywords</h3>
            <div className="chips">{paper.keywords.map((word) => <span key={word}>{word}</span>)}</div>
          </section>
        )}

        <div className="paper-detail-actions">
          {paper.paperUrl && <a className="primary-action" href={paper.paperUrl} target="_blank" rel="noopener noreferrer">Open paper</a>}
          {paper.pdfUrl && <a className="text-button" href={paper.pdfUrl} target="_blank" rel="noopener noreferrer">Open PDF</a>}
          {onSave && <button type="button" disabled={isSaved} onClick={() => onSave(paper)}>{isSaved ? 'Saved' : 'Save paper'}</button>}
        </div>
      </section>
    </div>
  );
}
