const LEVELS = { None: 0, Beginner: 1, Intermediate: 2, Advanced: 3, Expert: 4 };
export const MATCH_WEIGHTS = { requiredSkills: 40, proficiency: 20, experience: 15, roleSuitability: 10, availability: 10, evidence: 5 };
const relatedGroups = [
  ['tensorflow', 'pytorch', 'scikit-learn', 'machine learning'],
  ['react', 'vue', 'angular'], ['node.js', 'express', 'nestjs'], ['mongodb', 'postgresql', 'mysql', 'sql']
];
const norm = value => String(value || '').trim().toLowerCase();
export const classify = (required, available) => {
  const r = norm(required); const exact = available.find(s => norm(s.name) === r);
  if (exact) return { type: 'Exact Match', skill: exact };
  const group = relatedGroups.find(items => items.includes(r));
  const related = group && available.find(s => group.includes(norm(s.name)));
  return related ? { type: 'Related Match', skill: related } : { type: 'Missing Skill', skill: null };
};
export const profileSkills = user => {
  const verified = Array.isArray(user.verifiedSkills) ? user.verifiedSkills : [];
  const claimedNames = new Set([...(user.skills || []), ...(user.skillDetails || []).map(item => item?.name)].filter(Boolean).map(norm));
  // A profile claim only identifies a skill. It supplies neither proficiency nor evidence.
  return [...claimedNames].map(name => {
    const record = verified.find(item => norm(item.normalizedSkill || item.skill) === name);
    return record ? { name: record.skill, level: record.proficiency, verified: true, evidenceConfidence: Number(record.confidence || 0) / 100, verifiedScore: record.overallScore } : { name, level: 'None', verified: false, evidenceConfidence: 0 };
  });
};
export function scoreMatch({ candidate, requirements, roles = [] }) {
  const skills = profileSkills(candidate); const required = requirements.length ? requirements : [];
  const rows = required.map(req => {
    const result = classify(req.name, skills); const have = result.skill?.level || 'None'; const requiredLevel = req.requiredLevel || 'Intermediate';
    const proficiency = Math.min(1, LEVELS[have] / LEVELS[requiredLevel]);
    return { requiredSkill: req.name, requiredLevel, candidateSkill: result.skill?.name || null, candidateLevel: have, result: result.type === 'Exact Match' && proficiency < 1 ? 'Insufficient Proficiency' : result.type, mandatory: ['High', 'Critical'].includes(req.importance), proficiency, evidenceConfidence: result.skill?.evidenceConfidence ?? 0 };
  });
  const totalImportance = rows.reduce((n, row) => n + (row.mandatory ? 2 : 1), 0) || 1;
  const weighted = rows.reduce((n, row) => n + (row.result === 'Exact Match' ? 1 : row.result === 'Related Match' ? .55 : 0) * (row.mandatory ? 2 : 1), 0) / totalImportance;
  const prof = rows.reduce((n, row) => n + row.proficiency, 0) / (rows.length || 1);
  const criticalMissing = rows.some(row => row.mandatory && ['Missing Skill', 'Insufficient Proficiency'].includes(row.result));
  const experience = ({ Beginner: .35, Intermediate: .6, Advanced: .82 }[candidate.experience] || .4);
  const preferred = candidate.matchingPreferences?.preferredRoles || [];
  const role = roles.find(r => preferred.some(p => norm(p) === norm(r.roleName))) || roles.find(r => rows.some(x => r.requiredSkills?.some(s => norm(s.name) === norm(x.requiredSkill) && x.result === 'Exact Match')));
  const roleSuitability = role ? .8 : .4;
  const availability = ({ Available: 1, 'Part-time': .7, Limited: .35, Unavailable: 0 }[candidate.matchingPreferences?.availability] ?? .35);
  const evidence = rows.reduce((n, row) => n + row.evidenceConfidence, 0) / (rows.length || 1);
  const breakdown = { requiredSkills: Math.round(weighted * 40), proficiency: Math.round(prof * 20), experience: Math.round(experience * 15), roleSuitability: Math.round(roleSuitability * 10), availability: Math.round(availability * 10), evidence: Math.round(evidence * 5) };
  let overallMatchScore = Object.values(breakdown).reduce((a, b) => a + b, 0);
  if (criticalMissing) overallMatchScore = Math.min(overallMatchScore, 59);
  const matchedSkills = rows.filter(r => r.result === 'Exact Match').map(r => r.requiredSkill);
  const relatedSkills = rows.filter(r => r.result === 'Related Match').map(r => r.requiredSkill);
  const missingSkills = rows.filter(r => ['Missing Skill', 'Insufficient Proficiency'].includes(r.result)).map(r => r.requiredSkill);
  return { overallMatchScore, classification: overallMatchScore >= 90 ? 'Excellent Match' : overallMatchScore >= 75 ? 'Strong Match' : overallMatchScore >= 60 ? 'Moderate Match' : overallMatchScore >= 40 ? 'Low Match' : 'Weak Match', scoreBreakdown: breakdown, comparison: rows, matchedSkills, relatedSkills, missingSkills, criticalMandatoryGap: criticalMissing, recommendedRole: role?.roleName || null, explanation: `${matchedSkills.length} exact match${matchedSkills.length === 1 ? '' : 'es'}${relatedSkills.length ? ` and ${relatedSkills.length} related match${relatedSkills.length === 1 ? '' : 'es'}` : ''}. ${missingSkills.length ? `Needs review for ${missingSkills.join(', ')}.` : 'No required skill gaps were found.'}${criticalMissing ? ' A mandatory requirement is not yet satisfied, so this is not promoted above a low match.' : ''}` };
}
