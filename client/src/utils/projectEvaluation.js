// Shared by the on-screen report and the PDF so both always show the same evaluation.
function legacy(idea) {
  const match = idea.personalizedMatch || {};
  const labels = [['Technical', 'technologyFit', 'technologyMatch'], ['Time', 'timeFit', 'timeCompatibility'], ['Budget', 'budgetFit', 'budgetCompatibility'], ['Team', 'teamFit', 'teamCompatibility'], ['Skills', 'skillFit', 'skillMatch']];
  const feasibility = labels.map(([label, modernKey, oldKey]) => {
    const value = match[modernKey] ?? match[oldKey] ?? 0;
    return { label, status: value >= 85 ? 'Ready' : value >= 70 ? 'Manageable' : 'Needs work', explanation: 'Estimated from the profile available when this idea was generated.' };
  });
  return {
    feasibility,
    recommendation: {
      verdict: (match.overallScore || 0) >= 85 ? 'Recommended' : 'Consider Carefully',
      strongestReason: idea.whyThisMatchesYou?.[0] || 'It matches the saved project profile.',
      biggestConcern: idea.potentialChallenges?.[0] || 'Validate the core workflow before expanding.',
      validateFirst: 'Confirm the primary user problem with a small pilot.',
    },
    developmentPlan: idea.recommendedImprovements || [],
  };
}

export function getEvaluation(idea) {
  const generated = idea.feasibility && idea.buildRecommendation
    ? {
        feasibility: Object.entries(idea.feasibility).map(([key, value]) => ({ label: key[0].toUpperCase() + key.slice(1), status: value.status, explanation: value.explanation })),
        recommendation: { verdict: idea.buildRecommendation.verdict, strongestReason: idea.buildRecommendation.reasonToBuild, biggestConcern: idea.buildRecommendation.biggestConcern, validateFirst: idea.buildRecommendation.validateFirst },
        developmentPlan: idea.developmentPlan || idea.recommendedImprovements || [],
      }
    : null;
  const evaluation = generated || idea.evaluation || legacy(idea);
  return { feasibility: evaluation.feasibility || [], recommendation: evaluation.recommendation || {}, developmentPlan: evaluation.developmentPlan || [] };
}
