const formatAuthors = (authors = []) => {
  if (!authors.length) return 'Authors unavailable';
  if (authors.length <= 3) return authors.join(', ');
  return `${authors.slice(0, 3).join(', ')} et al.`;
};

const TYPE_LABELS = {
  journal: 'journal', conference: 'conference', preprint: 'preprint',
  review: 'review', survey: 'survey', dataset: 'dataset paper', other: null
};

export default function PaperCard({ paper, isSaved, isSelected, onViewDetails, onSave, onToggleSelect, onRemove }) {
  const venue = paper.journal || paper.conference || paper.source;
  const score = typeof paper.relevanceScore === 'number' ? paper.relevanceScore : null;
  const typeLabel = TYPE_LABELS[paper.researchType] || null;

  return (
    <article className={`paper-card${isSelected ? ' selected' : ''}`}>
      <div className="paper-card-top">
        <div className="paper-score" title="AI-based relevance estimate calculated by this application">
          <strong>{score === null ? '—' : `${score}%`}</strong>
          <small>relevance</small>
        </div>
        <div className="paper-card-headings">
          <h3>{paper.title}</h3>
          <p className="paper-meta">
            {formatAuthors(paper.authors)} · {paper.publicationYear || 'Year unknown'} · {venue}
          </p>
          <div className="paper-tags">
            {typeLabel && <span className="tag">{typeLabel}</span>}
            {/* Tri-state: only render a badge when the status is actually known. */}
            {paper.openAccess === true && <span className="tag tag-open">open access</span>}
            {paper.openAccess === false && <span className="tag tag-muted">not open access</span>}
            {typeof paper.citationCount === 'number' && (
              <span className="tag" title="Citation count is shown as an additional reference signal only">
                {paper.citationCount} citations
              </span>
            )}
            {paper.source && <span className="tag tag-muted">{paper.source}</span>}
          </div>
        </div>
      </div>

      {paper.abstract
        ? <p className="paper-abstract">{paper.abstract.slice(0, 240)}{paper.abstract.length > 240 ? '…' : ''}</p>
        : <p className="paper-abstract paper-abstract-missing">No abstract was returned by the source for this paper.</p>}

      {paper.relevanceExplanation && (
        <p className="paper-why"><b>Why relevant:</b> {paper.relevanceExplanation}</p>
      )}

      <div className="paper-card-actions">
        {onToggleSelect && (
          <label className="paper-select">
            <input type="checkbox" checked={Boolean(isSelected)} onChange={() => onToggleSelect(paper)} />
            Select
          </label>
        )}
        {onViewDetails && <button type="button" onClick={() => onViewDetails(paper)}>View details</button>}
        {/* Rendered only when the provider supplied a URL that passed validation. */}
        {paper.paperUrl && (
          <a className="paper-link-button" href={paper.paperUrl} target="_blank" rel="noopener noreferrer">Open paper</a>
        )}
        {onRemove && <button type="button" className="danger" onClick={() => onRemove(paper)}>Remove</button>}
        {onSave && (
          <button type="button" className="primary" disabled={isSaved} onClick={() => onSave(paper)}>
            {isSaved ? 'Saved' : 'Save paper'}
          </button>
        )}
      </div>
    </article>
  );
}
