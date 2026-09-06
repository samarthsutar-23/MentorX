export default function PaperCard({ paper, isSaved, isSelected, onViewDetails, onOpenPaper, onSave, onToggleCompare, onRemove }) {
  const authors = (paper.authors || []).slice(0, 3).join(', ') + ((paper.authors || []).length > 3 ? ' et al.' : '');
  const venue = paper.journal || paper.conference || paper.source;

  return (
    <article className={`paper-card${isSelected ? ' selected' : ''}`}>
      <div className="paper-card-top">
        <div className="paper-score" title="AI-based relevance estimate">
          {typeof paper.relevanceScore === 'number' ? `${paper.relevanceScore}%` : '—'}
          <small>relevance</small>
        </div>
        <div>
          <h3>{paper.title}</h3>
          <p className="paper-meta">{authors || 'Authors unavailable'} · {paper.publicationYear || paper.year || 'Year unknown'} · {venue}</p>
        </div>
      </div>

      {paper.abstract && <p className="paper-abstract">{paper.abstract.slice(0, 220)}{paper.abstract.length > 220 ? '…' : ''}</p>}

      {paper.relevanceExplanation && <p className="paper-why"><b>Why relevant:</b> {paper.relevanceExplanation}</p>}

      <div className="paper-card-actions">
        {onToggleCompare && (
          <label className="paper-select">
            <input type="checkbox" checked={Boolean(isSelected)} onChange={() => onToggleCompare(paper)} />
            Select
          </label>
        )}
        {onViewDetails && <button type="button" onClick={() => onViewDetails(paper)}>View details</button>}
        {(paper.paperUrl || onOpenPaper) && (
          <button type="button" onClick={() => (onOpenPaper ? onOpenPaper(paper) : window.open(paper.paperUrl, '_blank', 'noopener'))}>
            Open paper
          </button>
        )}
        {onSave && <button type="button" disabled={isSaved} onClick={() => onSave(paper)}>{isSaved ? 'Saved' : 'Save paper'}</button>}
        {onRemove && <button type="button" className="danger" onClick={() => onRemove(paper)}>Remove</button>}
      </div>
    </article>
  );
}
