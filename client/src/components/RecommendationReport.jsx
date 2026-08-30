const labelize = (value) => value.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase());

function ListSection({ title, items = [] }) {
  return <section className="report-section"><h3>{title}</h3><ul>{items.map((item, index) => <li key={`${title}-${index}`}>{item}</li>)}</ul></section>;
}

export default function RecommendationReport({ idea, onClose, showActions = true }) {
  if (!idea) return null;
  const matchEntries = Object.entries(idea.personalizedMatch || {}).filter(([key]) => key !== 'overallScore');
  return <section className="recommendation-report" aria-labelledby="report-title">
    <header className="report-header"><div><p className="eyebrow">PERSONALIZED PROJECT REPORT</p><h2 id="report-title">{idea.title}</h2><p>{idea.description}</p></div><div className="report-score"><b>{idea.personalizedMatch?.overallScore || 0}%</b><span>Personalized match</span></div></header>
    {showActions && <div className="report-actions no-print"><button type="button" className="text-button" onClick={onClose}>Close report</button><button type="button" className="primary-action" onClick={() => window.print()}>Print / save PDF</button></div>}
    <div className="report-summary"><span><b>Domain</b>{idea.domain}</span><span><b>Difficulty</b>{idea.difficulty}</span><span><b>Timeline</b>{idea.estimatedDuration}</span><span><b>Budget</b>{idea.estimatedBudget}</span><span><b>Team</b>{idea.recommendedTeamSize}</span></div>
    <div className="report-grid"><section className="report-section"><h3>Problem to solve</h3><p>{idea.problem}</p></section><section className="report-section"><h3>Recommended solution</h3><p>{idea.solution}</p></section><ListSection title="Target users" items={idea.targetUsers}/><ListSection title="Key features" items={idea.keyFeatures}/><ListSection title="Required skills" items={idea.requiredSkills}/><ListSection title="Technology stack" items={idea.technologyStack}/></div>
    <div className="report-insights"><ListSection title="Why it fits you" items={idea.whyThisMatchesYou}/><section className="report-section"><h3>Match breakdown</h3>{matchEntries.map(([key, value]) => <div className="report-match-row" key={key}><span>{labelize(key)}</span><b>{value}%</b></div>)}</section></div>
    <div className="report-grid report-outlook"><section className="report-section"><h3>Innovation</h3><p>{idea.innovation}</p></section><section className="report-section"><h3>Industry relevance</h3><p>{idea.industryRelevance}</p></section><section className="report-section"><h3>Commercial potential</h3><p>{idea.commercialPotential}</p></section><section className="report-section"><h3>Scalability</h3><p>{idea.scalability}</p></section><section className="report-section"><h3>Expected outcome</h3><p>{idea.expectedOutcome}</p></section><ListSection title="Potential challenges" items={idea.potentialChallenges}/><ListSection title="Recommended next steps" items={idea.recommendedImprovements}/></div>
  </section>;
}
