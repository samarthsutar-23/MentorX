import { generateGeminiText } from './geminiClient.js';
import AppError from '../utils/AppError.js';
import { calculateSkillGap, importanceWeight, levels, normalizeName } from './skillGapScoring.js';
const clean = (value, max = 500) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const parseJson = (raw) => JSON.parse(String(raw).replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim());

export const validateRequiredSkills = (skills) => {
  if (!Array.isArray(skills) || skills.length > 60) throw new AppError('Required skills must be a list of at most 60 items.', 400);
  const unique = new Map();
  for (const item of skills) {
    const name = clean(item?.name, 80);
    if (!name) continue;
    const requiredLevel = Object.hasOwn(levels, item.requiredLevel) && item.requiredLevel !== 'None' ? item.requiredLevel : 'Intermediate';
    const importance = Object.hasOwn(importanceWeight, item.importance) ? item.importance : 'Medium';
    const category = ['Technical', 'Non-technical', 'Domain', 'Other'].includes(item.category) ? item.category : 'Technical';
    unique.set(normalizeName(name), { name, category, requiredLevel, importance, reason: clean(item.reason), relatedTask: clean(item.relatedTask, 180) });
  }
  return [...unique.values()];
};

export const inferRequiredSkills = async ({ project, phases, tasks, extraRequirements }) => {
  const prompt = `Identify project skills as JSON only: {"skills":[{"name":"...","category":"Technical|Non-technical|Domain|Other","requiredLevel":"Beginner|Intermediate|Advanced|Expert","importance":"Low|Medium|High|Critical","reason":"...","relatedTask":"..."}]}. Infer only justified requirements from supplied data; do not claim unknown project facts. Include concise technical and relevant non-technical skills.\nProject: ${JSON.stringify({ title: project.title, description: project.description, techStack: project.techStack, phases: phases.map((p) => ({ name: p.name, description: p.description })), tasks: tasks.map((t) => ({ title: t.title, description: t.description })), extraRequirements })}`;
  const raw = await generateGeminiText(prompt, { responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: 2500 });
  const parsed = parseJson(raw);
  return validateRequiredSkills(parsed.skills);
};

export { calculateSkillGap };

export const generateGapRecommendations = async ({ project, analysis }) => {
  const gaps = [...analysis.partialSkills, ...analysis.missingSkills].sort((a, b) => importanceWeight[b.importance] - importanceWeight[a.importance] || b.gapScore - a.gapScore);
  if (!gaps.length) return { source: 'rules', items: [], note: 'No identified skill gaps.' };
  const prompt = `Return JSON only: {"items":[{"skill":"...","priority":"...","internalDevelopment":{"recommendedMember":"...","currentLevel":"...","targetLevel":"...","duration":"...","learningRecommendations":["..."],"practicalTasks":["..."]},"recruitment":{"recommendedRole":"...","requiredSkills":["..."],"reason":"...","responsibilities":["..."]}}]}. Give conservative suggestions grounded only in the provided project and profile. If internal development is not justified, say "Not recommended"; never invent candidate profiles.\nProject: ${JSON.stringify({ title: project.title, description: project.description })}\nGaps and existing profile: ${JSON.stringify({ gaps, members: analysis.memberSkillMapping })}`;
  try {
    const response = parseJson(await generateGeminiText(prompt, { responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: 3000 }));
    const items = Array.isArray(response.items) ? response.items.filter((item) => gaps.some((gap) => normalizeName(gap.name) === normalizeName(item.skill))).map((item) => {
      const gap = gaps.find((candidate) => normalizeName(candidate.name) === normalizeName(item.skill));
      const suggestedMember = clean(item.internalDevelopment?.recommendedMember, 100);
      const knownMember = analysis.memberSkillMapping.find((member) => normalizeName(member.name) === normalizeName(suggestedMember));
      return { skill: gap.name, priority: clean(item.priority, 100), internalDevelopment: { recommendedMember: knownMember?.name || 'Not recommended', currentLevel: gap.availableLevel, targetLevel: gap.requiredLevel, duration: clean(item.internalDevelopment?.duration, 80), learningRecommendations: Array.isArray(item.internalDevelopment?.learningRecommendations) ? item.internalDevelopment.learningRecommendations.map((x) => clean(x, 240)).slice(0, 5) : [], practicalTasks: Array.isArray(item.internalDevelopment?.practicalTasks) ? item.internalDevelopment.practicalTasks.map((x) => clean(x, 240)).slice(0, 5) : [] }, recruitment: { recommendedRole: clean(item.recruitment?.recommendedRole, 100), requiredSkills: Array.isArray(item.recruitment?.requiredSkills) ? item.recruitment.requiredSkills.map((x) => clean(x, 80)).slice(0, 12) : [], reason: clean(item.recruitment?.reason, 500), responsibilities: Array.isArray(item.recruitment?.responsibilities) ? item.recruitment.responsibilities.map((x) => clean(x, 240)).slice(0, 5) : [] } };
    }) : [];
    return { source: 'gemini', items };
  } catch {
    return { source: 'fallback', items: gaps.map((gap) => ({ skill: gap.name, priority: `${gap.importance} importance · ${gap.severity} gap`, internalDevelopment: { recommendedMember: gap.status === 'Partially Available' ? analysis.memberSkillMapping[0]?.name : 'Not recommended', currentLevel: gap.availableLevel, targetLevel: gap.requiredLevel, duration: 'Assess with a mentor', learningRecommendations: ['Choose a focused course or official documentation after confirming the learning path.'], practicalTasks: gap.relatedTask ? [`Complete or prototype: ${gap.relatedTask}`] : ['Build a small project-relevant proof of skill.'] }, recruitment: { recommendedRole: gap.status === 'Missing' && ['High', 'Critical'].includes(gap.severity) ? `${gap.name} specialist` : '', requiredSkills: [gap.name], reason: 'Consider external recruitment if the project timeline does not allow internal development.', responsibilities: gap.relatedTask ? [gap.relatedTask] : [] } })) };
  }
};
