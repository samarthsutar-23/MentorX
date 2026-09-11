const labels = {
  technicalFeasibility: 'Technical', skillFeasibility: 'Skill', timeFeasibility: 'Time', financialFeasibility: 'Financial', dataFeasibility: 'Data', resourceFeasibility: 'Resource', teamFeasibility: 'Team', scalabilityFeasibility: 'Scalability', commercialFeasibility: 'Industry / commercial'
};

export default function FeasibilityReport({ analysis, onAnalyzeAgain, onSave, saving, onViewProject }) {
  if (!analysis) return null;
  const categories = Object.keys(labels);
  return <section className="feasibility-report" aria-labelledby="feasibility-report-title">
    <header className="feasibility-result-header">
      <div><p className="eyebrow">AI FEASIBILITY ESTIMATE</p><h2 id="feasibility-report-title">{analysis.overallFeasibility.classification}</h2><p>{analysis.overallFeasibility.summary}</p></div>
      <div className="feasibility-score"><b>{analysis.overallFeasibility.score}</b><span>out of 100</span></div>
    </header>
    <p className="estimate-note">This AI suitability estimate is informed by the project and constraints provided. It is not mathematically exact and should be validated with real users, costs, and technical research.</p>
    <div className="feasibility-actions no-print"><button type="button" className="text-button" onClick={onAnalyzeAgain}>Analyze again</button><button type="button" className="text-button" onClick={onViewProject}>View project</button><button type="button" className="text-button" onClick={() => window.print()}>Export report</button><button type="button" className="primary-action" disabled={saving} onClick={onSave}>{saving ? 'Saving…' : 'Save analysis'}</button></div>
    <section><h3 className="feasibility-section-title">Nine feasibility dimensions</h3><div className="feasibility-category-grid">{categories.map((key) => { const item = analysis[key]; return <article className="feasibility-category" key={key}><div className="category-heading"><h4>{labels[key]}</h4><b>{item.score}%</b></div><div className="score-bar"><span style={{ width: `${item.score}%` }} /></div><p>{item.analysis}</p><ul>{item.recommendations.map((recommendation, index) => <li key={index}>{recommendation}</li>)}</ul></article>; })}</div></section>
    <div className="feasibility-detail-grid">
      <article><h3>Skill gaps</h3>{analysis.skillGaps.length ? <ul>{analysis.skillGaps.map((gap, index) => <li key={index}>{gap}</li>)}</ul> : <p>No material skill gaps were detected from the profile and technology stack provided.</p>}</article>
      <article><h3>Personalized recommendations</h3><ul>{analysis.personalizedRecommendations.map((item, index) => <li key={index}>{item}</li>)}</ul></article>
      <article><h3>MVP recommendation</h3><p>{analysis.mvpRecommendation.reason}</p><h4>MVP features</h4><ul>{analysis.mvpRecommendation.mvpFeatures.map((item, index) => <li key={index}>{item}</li>)}</ul><h4>Future features</h4><ul>{analysis.mvpRecommendation.futureFeatures.map((item, index) => <li key={index}>{item}</li>)}</ul></article>
      <article className="final-decision"><h3>Final recommendation</h3><b>{analysis.finalRecommendation.decision}</b><p>{analysis.finalRecommendation.reason}</p></article>
    </div>
    <section className="risk-section"><h3 className="feasibility-section-title">Risk analysis</h3><div className="risk-list">{analysis.majorRisks.map((risk, index) => <article key={index}><div><h4>{risk.risk}</h4><span className={`risk-severity ${risk.severity.toLowerCase()}`}>{risk.severity}</span></div><p><b>Impact:</b> {risk.impact}</p><p><b>Mitigation:</b> {risk.mitigation}</p></article>)}</div></section>
  </section>;
}
