const levels = { None: 0, Beginner: 1, Intermediate: 2, Advanced: 3, Expert: 4 };
const importanceWeight = { Low: 1, Medium: 2, High: 3, Critical: 4 };
const normalizeName = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const calculateSkillGap = ({ requiredSkills, member, tasks }) => {
  const profileSkills = new Set((member.skills || []).map(normalizeName));
  const activeTasks = tasks.filter((task) => String(task.assignee || '') === String(member._id) && task.status !== 'Completed');
  const availability = Math.max(0.25, 1 - Math.min(activeTasks.length, 6) * 0.1);
  const memberLevel = member.experience || 'Beginner';
  const map = requiredSkills.map((skill) => {
    const listed = profileSkills.has(normalizeName(skill.name));
    const availableLevel = listed ? memberLevel : 'None';
    const enoughLevel = levels[availableLevel] >= levels[skill.requiredLevel];
    // The app stores only skill-name strings. These cannot be treated as verified evidence.
    const confidence = listed ? 0.35 : 0;
    const weightedCapacity = listed ? Math.min(1, (levels[availableLevel] / levels[skill.requiredLevel]) * availability) * confidence : 0;
    const status = !listed ? 'Missing' : (enoughLevel && availability >= 0.7 && confidence >= 0.7 ? 'Available' : 'Partially Available');
    const gapScore = Math.round((1 - weightedCapacity) * 100);
    const severity = status === 'Available' ? 'No Gap' : gapScore >= 85 && skill.importance === 'Critical' ? 'Critical' : gapScore >= 85 ? 'High' : gapScore >= 60 ? 'Medium' : 'Low';
    return { ...skill, availableLevel, status, severity, gapScore, evidenceConfidence: confidence, memberAvailability: Math.round(availability * 100), members: [{ userId: String(member._id), name: member.name, level: availableLevel, evidence: listed ? 'Self-reported profile skill; unverified' : 'Not listed', verified: false }] };
  });
  const weights = map.map((item) => importanceWeight[item.importance]);
  const coverage = map.length ? Math.round(map.reduce((sum, item, i) => sum + (1 - item.gapScore / 100) * weights[i], 0) / weights.reduce((a, b) => a + b, 0) * 100) : 0;
  const ready = coverage >= 80 && !map.some((item) => item.severity === 'Critical');
  return {
    requiredSkills: map,
    availableSkills: map.filter((item) => item.status === 'Available'),
    partialSkills: map.filter((item) => item.status === 'Partially Available'),
    missingSkills: map.filter((item) => item.status === 'Missing'),
    criticalGaps: map.filter((item) => item.severity === 'Critical'),
    skillGapScores: map.map(({ name, gapScore, severity, evidenceConfidence, memberAvailability }) => ({ name, gapScore, severity, evidenceConfidence, memberAvailability })),
    memberSkillMapping: [{ userId: String(member._id), name: member.name, experience: memberLevel, selfReportedSkills: member.skills || [], assignedTaskCount: activeTasks.length }],
    overallSkillCoverage: coverage,
    readinessAssessment: ready ? 'The current team snapshot covers most weighted requirements. Confirm self-reported skills with practical evidence before assigning critical work.' : `Team readiness is ${coverage}% on the available evidence. Address the highest-priority gaps and verify self-reported skills before delivery.`
  };
};

export { importanceWeight, levels, normalizeName };
