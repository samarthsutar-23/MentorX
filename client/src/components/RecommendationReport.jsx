import { Link, useNavigate } from 'react-router-dom';

const List = ({ title, items = [] }) => <section className="report-section"><h3>{title}</h3><ul>{items.map((item, index) => <li key={`${title}-${index}`}>{item}</li>)}</ul></section>;
const Status = ({ item }) => <div className={`readiness-row ${String(item?.status || 'Needs work').toLowerCase().replaceAll(' ', '-')}`}><div><b>{item?.label}</b><span>{item?.explanation}</span></div><em>{item?.status}</em></div>;
function legacy(idea) { const match = idea.personalizedMatch || {}; const labels = [['Technical', 'technologyMatch'], ['Time', 'timeCompatibility'], ['Budget', 'budgetCompatibility'], ['Team', 'teamCompatibility'], ['Skills', 'skillMatch']]; const feasibility = labels.map(([label, key]) => ({ label, status: (match[key] || 0) >= 85 ? 'Ready' : (match[key] || 0) >= 70 ? 'Manageable' : 'Needs work', explanation: 'Estimated from the profile available when this idea was generated.' })); return { feasibility, recommendation: { verdict: (match.overallScore || 0) >= 85 ? 'Recommended' : 'Consider Carefully', strongestReason: idea.whyThisMatchesYou?.[0] || 'It matches the saved project profile.', biggestConcern: idea.potentialChallenges?.[0] || 'Validate the core workflow before expanding.', validateFirst: 'Confirm the primary user problem with a small pilot.' }, developmentPlan: idea.recommendedImprovements || [] }; }

export default function RecommendationReport({ idea }) {
  const navigate = useNavigate(); const evaluation = idea.evaluation || legacy(idea); const feasibility = evaluation.feasibility || []; const recommendation = evaluation.recommendation || {};
  return <article className="recommendation-report" aria-labelledby="report-title">
    <div className="report-actions no-print"><button className="text-button" onClick={() => navigate(-1)}>Back</button><button className="primary-action" onClick={() => window.print()}>Print / save PDF</button></div>
    <header className="report-header"><div><p className="eyebrow">PROJECT EVALUATION REPORT</p><h1 id="report-title">{idea.title}</h1><p>{idea.description}</p></div><div className="report-score"><b>{idea.personalizedMatch?.overallScore || '—'}%</b><span>personalized match</span></div></header>
    <section className="report-overview"><span><b>Domain</b>{idea.domain}</span><span><b>Difficulty</b>{idea.difficulty}</span><span><b>Estimated duration</b>{idea.estimatedDuration}</span><span><b>Estimated budget</b>{idea.estimatedBudget}</span><span><b>Team size</b>{idea.recommendedTeamSize}</span></section>
    <div className="report-layout">
      <section className="report-section wide"><h2>Why this project?</h2><List title="Personal fit" items={idea.whyThisMatchesYou} /></section>
      <section className="report-section"><h2>Problem & solution</h2><h3>Problem</h3><p>{idea.problem}</p><h3>Proposed solution</h3><p>{idea.solution}</p><List title="Target users" items={idea.targetUsers} /></section>
      <section className="report-section"><h2>What will I build?</h2><List title="Key features" items={idea.keyFeatures} /><List title="Technology stack" items={idea.technologyStack} /><List title="Required skills" items={idea.requiredSkills} /></section>
      <section className="report-section wide"><h2>Feasibility check</h2><p className="report-note">Planning assessments based on your inputs; they are not guarantees or measured results.</p><div className="readiness-list">{feasibility.map((item) => <Status key={item.label} item={item} />)}</div></section>
      <section className="report-section"><h2>Project value</h2><h3>Innovation / uniqueness</h3><p>{idea.innovation}</p><h3>Industry relevance</h3><p>{idea.industryRelevance}</p><h3>Commercial potential</h3><p>{idea.commercialPotential}</p><h3>Scalability</h3><p>{idea.scalability}</p></section>
      <section className="report-section"><h2>Risks & challenges</h2><List title="Risks to manage" items={idea.potentialChallenges} /><List title="How to reduce them" items={idea.recommendedImprovements} /></section>
      <section className="report-section"><h2>Expected outcome</h2><p>{idea.expectedOutcome}</p></section><List title="Recommended development plan" items={evaluation.developmentPlan} />
    </div>
    <section className="build-decision"><p className="eyebrow">SHOULD YOU BUILD THIS?</p><h2>{recommendation.verdict || 'Consider Carefully'}</h2><div className="decision-reasons"><p><b>Strongest reason</b>{recommendation.strongestReason}</p><p><b>Biggest concern</b>{recommendation.biggestConcern}</p><p><b>Validate first</b>{recommendation.validateFirst}</p></div><h3>Build readiness</h3><div className="readiness-list">{feasibility.map((item) => <Status key={`decision-${item.label}`} item={item} />)}</div></section>
    <footer className="report-footer no-print"><Link to="/project-mentor/idea-generator">Generate new ideas</Link></footer>
  </article>;
}
