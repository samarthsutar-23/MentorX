import { generateGeminiText } from './geminiClient.js';
import AppError from '../utils/AppError.js';

const clean = (value, max = 500) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const normalize = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const parseJson = (raw) => {
  const text = String(raw || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(text);
  } catch {
    throw new AppError(
      'The AI service returned an invalid response. Please generate the recommendations again.',
      502
    );
  }
};

const levels = {
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
  Expert: 4
};

const weights = {
  skills: 35,
  proficiency: 20,
  experience: 15,
  domain: 10,
  interest: 10,
  availability: 10
};

const list = (value, max = 10) =>
  Array.isArray(value)
    ? value.map((item) => clean(String(item), 250))
        .filter(Boolean)
        .slice(0, max)
    : [];

export async function generateProjectRoles({ project, phases, tasks }) {
  const prompt = `You are a project staffing analyst. Return valid JSON only in this exact shape: {"roles":[{"roleName":"...","description":"...","responsibilities":["..."],"requiredSkills":[{"name":"...","requiredLevel":"Beginner|Intermediate|Advanced|Expert"}],"preferredExperience":"Beginner|Intermediate|Advanced|Expert","relevantPhases":["phase name"],"associatedTasks":["task title"],"importance":"Critical|High|Medium|Low","expectedContribution":"..."}]}. Identify only roles justified by this specific project, its technology stack, phases and tasks. Avoid generic roles and avoid unnecessary roles for a small project. Return 2 to 8 distinct roles. Do not invent project facts.
PROJECT: ${JSON.stringify({
    title: project.title,
    description: project.description,
    techStack: project.techStack,
    phases: phases.map(p => ({
      name: p.name,
      description: p.description
    })),
    tasks: tasks.map(t => ({
      title: t.title,
      description: t.description,
      status: t.status
    }))
  })}`;

  const parsed = parseJson(
    await generateGeminiText(prompt, {
      responseMimeType: 'application/json',
      temperature: 0.2,
      maxOutputTokens: 3500
    })
  );

  if (!Array.isArray(parsed.roles) || !parsed.roles.length) {
    throw new AppError(
      'AI could not identify project roles. Add more project details and try again.',
      422
    );
  }

  const seen = new Set();

  return parsed.roles.slice(0, 8).map((role) => {
    const roleName = clean(role.roleName, 100);

    if (!roleName || seen.has(normalize(roleName))) {
      return null;
    }

    seen.add(normalize(roleName));

    const requiredSkills = (
      Array.isArray(role.requiredSkills) ? role.requiredSkills : []
    )
      .map((skill) => ({
        name: clean(skill?.name, 80),
        requiredLevel: Object.hasOwn(levels, skill?.requiredLevel)
          ? skill.requiredLevel
          : 'Intermediate'
      }))
      .filter(skill => skill.name)
      .slice(0, 12);

    return {
      roleName,
      description: clean(role.description, 700),
      responsibilities: list(role.responsibilities, 8),
      requiredSkills,
      preferredExperience: Object.hasOwn(
        levels,
        role.preferredExperience
      )
        ? role.preferredExperience
        : 'Intermediate',
      relevantPhases: list(role.relevantPhases, 8),
      associatedTasks: list(role.associatedTasks, 12),
      importance: ['Critical', 'High', 'Medium', 'Low'].includes(
        role.importance
      )
        ? role.importance
        : 'Medium',
      expectedContribution: clean(role.expectedContribution, 500),
      status: 'active'
    };
  }).filter(Boolean);
}

function overlapScore(profileItems, targetItems) {
  if (!profileItems?.length) return null;

  if (!targetItems?.length) return 50;

  const profile = profileItems.map(normalize);

  const matches = targetItems.filter(target =>
    profile.some(item =>
      item === normalize(target) ||
      item.includes(normalize(target)) ||
      normalize(target).includes(item)
    )
  );

  return Math.round(
    matches.length / targetItems.length * 100
  );
}

function levelScore(memberLevel, requiredLevel) {
  if (!memberLevel || !requiredLevel) return null;

  const gap =
    (levels[memberLevel] || 1) -
    (levels[requiredLevel] || 2);

  return Math.max(25, Math.min(100, 75 + gap * 15));
}

function experienceScore(memberLevel, preferredLevel) {
  return levelScore(memberLevel, preferredLevel);
}

function domainScore(member, project) {
  const profile = [
    member.branch,
    ...(member.interests || [])
  ]
    .filter(Boolean)
    .map(normalize);

  if (!profile.length) return null;

  const projectWords = normalize(
    `${project.title} ${project.description} ${(project.techStack || []).join(' ')}`
  )
    .split(' ')
    .filter(word => word.length > 3);

  if (!projectWords.length) return null;

  return Math.min(
    100,
    Math.round(
      projectWords.filter(word =>
        profile.some(item =>
          item.includes(word) || word.includes(item)
        )
      ).length / Math.min(projectWords.length, 8) * 100
    )
  );
}

function suitabilityLabel(score) {
  if (score >= 85) return 'Excellent Fit';
  if (score >= 70) return 'Good Fit';
  if (score >= 50) return 'Moderate Fit';

  return 'Low Fit';
}

export function calculateRoleFit({ member, role, project }) {
  const required = role.requiredSkills || [];
  const memberSkills = member.skills || [];

  const skills = overlapScore(
    memberSkills,
    required.map(item => item.name)
  );

  const requiredLevels = required.map(
    skill => levels[skill.requiredLevel] || 2
  );

  const averageRequiredLevel = requiredLevels.length
    ? Object.keys(levels).find(
        key =>
          levels[key] === Math.max(
            1,
            Math.min(
              4,
              Math.round(
                requiredLevels.reduce(
                  (sum, value) => sum + value,
                  0
                ) / requiredLevels.length
              )
            )
          )
      )
    : null;

  const proficiency = levelScore(
    member.experience,
    averageRequiredLevel
  );

  const experience = experienceScore(
    member.experience,
    role.preferredExperience
  );

  const domain = domainScore(member, project);

  const interest = overlapScore(
    member.interests || [],
    [
      role.roleName,
      ...required.map(item => item.name)
    ]
  );

  // Availability is not collected in the current User model,
  // so it is deliberately excluded.
  const factors = {
    skills,
    proficiency,
    experience,
    domain,
    interest,
    availability: null
  };

  const active = Object.entries(factors).filter(
    ([, value]) => Number.isFinite(value)
  );

  const activeWeight = active.reduce(
    (sum, [key]) => sum + weights[key],
    0
  );

  const score = activeWeight
    ? Math.round(
        active.reduce(
          (sum, [key, value]) =>
            sum + value * weights[key],
          0
        ) / activeWeight
      )
    : 0;

  const matchingSkills = required
    .filter(skill =>
      memberSkills.some(item =>
        normalize(item) === normalize(skill.name) ||
        normalize(item).includes(normalize(skill.name)) ||
        normalize(skill.name).includes(normalize(item))
      )
    )
    .map(skill => skill.name);

  const missingSkills = memberSkills.length
    ? required
        .filter(skill => !matchingSkills.includes(skill.name))
        .map(skill => skill.name)
    : [];

  const coverage = Math.round(activeWeight / 90 * 100);

  return {
    suitabilityScore: score,
    suitabilityLevel: suitabilityLabel(score),
    matchingSkills,
    missingSkills,
    dataCoverage: coverage,
    confidence:
      coverage >= 80 ? 'High' :
      coverage >= 55 ? 'Medium' :
      'Low',
    factors
  };
}

export async function explainRoleRecommendations({
  project,
  recommendations
}) {
  if (!recommendations.length) return [];

  const prompt = `Return JSON only: {"items":[{"memberId":"exact supplied id","roleId":"exact supplied id","strengths":["..."],"improvementSuggestions":["..."],"explanation":"..."}]}. Explain only from the supplied project, role and profile evidence. Do not invent experience, certifications, portfolio proof or availability. Skills are self-reported profile strings. If profile skills are empty, say information is incomplete rather than calling the person unqualified.
DATA: ${JSON.stringify({
    project: {
      title: project.title,
      description: project.description,
      techStack: project.techStack
    },
    recommendations: recommendations.map(item => ({
      memberId: String(item.memberId),
      memberName: item.memberName,
      experience: item.experience,
      skills: item.skills,
      interests: item.interests,
      roleId: String(item.roleId),
      roleName: item.roleName,
      requiredSkills: item.requiredSkills,
      score: item.suitabilityScore,
      matchingSkills: item.matchingSkills,
      missingSkills: item.missingSkills,
      dataCoverage: item.dataCoverage
    }))
  })}`;

  try {
    const parsed = parseJson(
      await generateGeminiText(prompt, {
        responseMimeType: 'application/json',
        temperature: 0.2,
        maxOutputTokens: 3500
      })
    );

    return Array.isArray(parsed.items)
      ? parsed.items
      : [];
  } catch {
    // Scoring is deterministic; an AI explanation failure
    // must not discard valid scores.
    return [];
  }
}