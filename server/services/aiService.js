import AppError from '../utils/AppError.js';

const allowedDomains = ['Healthcare', 'Education', 'Finance', 'Agriculture', 'Cybersecurity', 'E-commerce', 'Environment', 'Transportation', 'Social Impact', 'Entertainment', 'Other'];
const allowedExperience = ['Beginner', 'Intermediate', 'Advanced'];
const allowedTypes = ['Web Application', 'Mobile Application', 'AI/ML', 'Data Science', 'SaaS', 'Enterprise Application', 'Automation', 'Other'];
const allowedTeams = ['Individual', '2 members', '3 members', '4 members', '5+ members'];

export const validateIdeaRequest = (body) => {
  const errors = {};
  if (!allowedDomains.includes(body.domain)) errors.domain = 'Choose a valid domain.';
  if (!Array.isArray(body.technicalSkills) || !body.technicalSkills.length || body.technicalSkills.length > 20) errors.technicalSkills = 'Select 1–20 technical skills.';
  if (!Array.isArray(body.preferredTechnologies) || !body.preferredTechnologies.length || body.preferredTechnologies.length > 20) errors.preferredTechnologies = 'Select 1–20 preferred technologies.';
  if (!allowedExperience.includes(body.experienceLevel)) errors.experienceLevel = 'Choose a valid experience level.';
  if (!allowedTypes.includes(body.projectType)) errors.projectType = 'Choose a valid project type.';
  if (!allowedTeams.includes(body.teamSize)) errors.teamSize = 'Choose a valid team size.';
  if (!body.availableTime?.trim() || body.availableTime.length > 60) errors.availableTime = 'Provide development time (maximum 60 characters).';
  if (!body.budget?.trim() || body.budget.length > 60) errors.budget = 'Provide a budget range.';
  if (!body.projectTitle?.trim() || body.projectTitle.length > 120) errors.projectTitle = 'Project title is required (maximum 120 characters).';
  if (!body.objective?.trim() || body.objective.length > 600) errors.objective = 'Project objective is required (maximum 600 characters).';
  if ((body.previousExperience || '').length > 1000 || (body.additionalRequirements || '').length > 1000) errors.additionalRequirements = 'Optional text must be no more than 1,000 characters.';
  if (Object.keys(errors).length) throw new AppError('Validation failed.', 400, errors);
  return { domain: body.domain, technicalSkills: body.technicalSkills.map(String).slice(0, 20), preferredTechnologies: body.preferredTechnologies.map(String).slice(0, 20), experienceLevel: body.experienceLevel, previousExperience: body.previousExperience?.trim() || '', projectType: body.projectType, teamSize: body.teamSize, availableTime: body.availableTime.trim(), budget: body.budget.trim(), projectTitle: body.projectTitle.trim(), objective: body.objective.trim(), additionalRequirements: body.additionalRequirements?.trim() || '' };
};

const schema = { type: 'object', additionalProperties: false, required: ['userProfileSummary', 'ideas'], properties: { userProfileSummary: { type: 'object', additionalProperties: false, required: ['skillLevel', 'mainSkills', 'preferredTechnologies', 'domain', 'teamSize', 'availableTime', 'budget'], properties: { skillLevel: { type: 'string' }, mainSkills: { type: 'array', items: { type: 'string' } }, preferredTechnologies: { type: 'array', items: { type: 'string' } }, domain: { type: 'string' }, teamSize: { type: 'string' }, availableTime: { type: 'string' }, budget: { type: 'string' } } }, ideas: { type: 'array', minItems: 5, maxItems: 5, items: { type: 'object', additionalProperties: false, required: ['title','description','problem','solution','targetUsers','domain','technologyStack','requiredSkills','difficulty','estimatedDuration','estimatedBudget','recommendedTeamSize','keyFeatures','innovation','industryRelevance','commercialPotential','scalability','expectedOutcome','personalizedMatch','whyThisMatchesYou','potentialChallenges','recommendedImprovements'], properties: { title:{type:'string'},description:{type:'string'},problem:{type:'string'},solution:{type:'string'},targetUsers:{type:'array',items:{type:'string'}},domain:{type:'string'},technologyStack:{type:'array',items:{type:'string'}},requiredSkills:{type:'array',items:{type:'string'}},difficulty:{type:'string'},estimatedDuration:{type:'string'},estimatedBudget:{type:'string'},recommendedTeamSize:{type:'string'},keyFeatures:{type:'array',items:{type:'string'}},innovation:{type:'string'},industryRelevance:{type:'string'},commercialPotential:{type:'string'},scalability:{type:'string'},expectedOutcome:{type:'string'},personalizedMatch:{type:'object',additionalProperties:false,required:['overallScore','skillMatch','technologyMatch','domainMatch','timeCompatibility','budgetCompatibility','teamCompatibility'],properties:{overallScore:{type:'integer',minimum:0,maximum:100},skillMatch:{type:'integer',minimum:0,maximum:100},technologyMatch:{type:'integer',minimum:0,maximum:100},domainMatch:{type:'integer',minimum:0,maximum:100},timeCompatibility:{type:'integer',minimum:0,maximum:100},budgetCompatibility:{type:'integer',minimum:0,maximum:100},teamCompatibility:{type:'integer',minimum:0,maximum:100}}},whyThisMatchesYou:{type:'array',items:{type:'string'}},potentialChallenges:{type:'array',items:{type:'string'}},recommendedImprovements:{type:'array',items:{type:'string'}} } } } } };

export const generatePersonalizedIdeas = async ({ profile, requirements }) => {
  // Free local mentor: deterministic personalization with no external API, key, or billing.
  // An OpenAI integration can be added later without changing the controller or route.
  return generateFreePersonalizedIdeas({ profile, requirements });
  /* Paid provider integration kept below for future opt-in use.
  const context = { profile: { name: profile.name, skills: profile.skills, interests: profile.interests, experience: profile.experience, college: profile.college, branch: profile.branch }, requirements };
  const instructions = `You are a personalized project mentor. Generate realistic, implementable project ideas tailored only to this user context: ${JSON.stringify(context)}. Rank the five best ideas first. Estimate suitability using the requested profile, time, budget, team and skills. Never expose hidden reasoning. If requirements are unrealistic, scope down to an MVP and explain this in potentialChallenges/recommendedImprovements. Return only the required JSON schema.`;
  const response = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4.1-mini', instructions, input: 'Generate the five personalized project ideas now.', text: { format: { type: 'json_schema', name: 'personalized_project_ideas', strict: true, schema } } }) });
  if (!response.ok) {
    // Return an actionable, safe message; never return the API key or raw provider payload.
    if (response.status === 401) throw new AppError('Your OpenAI API key is invalid or expired. Check OPENAI_API_KEY in server/.env.', 503);
    if (response.status === 429) throw new AppError('The AI service rate limit or account quota has been reached. Check your OpenAI billing and try again later.', 429);
    if (response.status === 404) throw new AppError(`The configured AI model "${process.env.OPENAI_MODEL || 'gpt-4.1-mini'}" is unavailable to this API key. Choose an available model in server/.env.`, 503);
    if (response.status === 400) throw new AppError('The AI request was rejected. Confirm your OpenAI model supports structured JSON output.', 502);
    throw new AppError('The AI service could not generate ideas right now. Please try again in a moment.', 502);
  }
  const data = await response.json();
  try { return JSON.parse(data.output_text); } catch { throw new AppError('The AI service returned an invalid response. Please try again.', 502); }
  */
};

const domainProblems = {
  Healthcare: ['appointment follow-up gaps', 'basic health-record organization'], Education: ['student learning support', 'project collaboration discovery'], Finance: ['personal spending visibility', 'small-budget planning'], Agriculture: ['local crop advisory access', 'farm task tracking'], Cybersecurity: ['basic security awareness', 'password hygiene tracking'], 'E-commerce': ['small-seller order organization', 'product discovery'], Environment: ['daily sustainability tracking', 'local waste reporting'], Transportation: ['commute planning', 'local ride coordination'], 'Social Impact': ['community volunteer coordination', 'local resource discovery'], Entertainment: ['event discovery', 'creator audience engagement'], Other: ['everyday workflow organization', 'community collaboration']
};

const keyword = (value, words) => words.some((word) => value.toLowerCase().includes(word));
const compactScope = (requirements) => requirements.experienceLevel === 'Beginner' || keyword(requirements.availableTime, ['2 weeks', '1 month']) || keyword(requirements.budget, ['Free', 'Below']);

const recommendationFocus = (requirements) => {
  const context = `${requirements.projectTitle} ${requirements.objective} ${requirements.additionalRequirements}`.toLowerCase();
  if (keyword(context, ['learn', 'study', 'student', 'course', 'tutor', 'education'])) return {
    label: 'learning support',
    features: ['Simple learner and mentor onboarding', 'Guided learning plan based on a learner\'s goal', 'Progress check-ins with saved resources', 'In-product feedback after each learning step'],
    challenges: ['Keep the first learning journey narrow instead of covering every subject.', 'Recruit a small group of learners and mentors for meaningful early feedback.', 'Make recommendations transparent and easy for learners to adjust.'],
    improvements: ['Launch one learning path for one target learner group.', 'Observe 5–10 learners completing the core journey.', 'Prioritize improvements from missed goals and feedback before adding analytics.']
  };
  if (keyword(context, ['team', 'collaborat', 'match', 'mentor', 'project'])) return {
    label: 'collaboration and matching',
    features: ['Role-based profiles with skills and availability', 'Relevant project or teammate recommendations', 'Saved matches and a clear contact workflow', 'Feedback after a connection or project milestone'],
    challenges: ['Define one matching workflow before adding social or chat features.', 'Encourage users to maintain accurate skills and availability.', 'Validate match quality with real project teams before automating more decisions.'],
    improvements: ['Start with a small, searchable pool of projects or collaborators.', 'Interview 5–10 users after they complete a match.', 'Use feedback to improve the matching signals before adding advanced ranking.']
  };
  if (keyword(context, ['track', 'progress', 'goal', 'habit', 'dashboard'])) return {
    label: 'progress tracking',
    features: ['Quick setup for a goal and success measure', 'Daily or weekly progress check-ins', 'A simple dashboard with saved milestones', 'Feedback prompts when progress stalls'],
    challenges: ['Avoid asking for more tracking data than users will consistently provide.', 'Make the first dashboard useful with only a few check-ins.', 'Test reminders carefully so they help rather than distract.'],
    improvements: ['Track one core outcome first.', 'Test the check-in flow with 5–10 target users.', 'Add deeper analytics only after the basic habit is stable.']
  };
  return {
    label: 'guided user workflow',
    features: ['Simple onboarding for the primary user role', 'A guided workflow that addresses the stated problem', 'Saved actions and a clear progress view', 'A short feedback prompt to improve the MVP'],
    challenges: ['Keep the MVP to one primary user journey.', 'Confirm that the workflow solves the stated problem with real target users.', 'Resist adding secondary features before the core task works reliably.'],
    improvements: ['Build the smallest usable version of the core workflow.', 'Interview 5–10 target users after they try it.', 'Use their feedback to choose the next feature instead of expanding by default.']
  };
};

function generateFreePersonalizedIdeas({ profile, requirements }) {
  const allSkills = [...new Set([...profile.skills, ...requirements.technicalSkills])];
  const technologies = [...new Set([...requirements.preferredTechnologies, ...allSkills])].slice(0, 6);
  const [problemOne, problemTwo] = domainProblems[requirements.domain] || domainProblems.Other;
  const isCompact = compactScope(requirements);
  const duration = isCompact ? requirements.availableTime : requirements.availableTime;
  const difficulty = isCompact ? (requirements.experienceLevel === 'Advanced' ? 'Intermediate' : requirements.experienceLevel) : requirements.experienceLevel;
  const team = requirements.teamSize;
  const objective = requirements.objective.replace(/[.!?]+$/, '');
  const focus = recommendationFocus(requirements);
  const baseTitle = requirements.projectTitle;
  const titles = [
    `${baseTitle} — MVP`,
    `${baseTitle} — Guided workflow`,
    `${baseTitle} — Recommendation flow`,
    `${baseTitle} — Progress experience`,
    `${baseTitle} — Feedback-led pilot`
  ];
  const scores = [94, 91, 88, 85, 82];
  const teamScore = team === 'Individual' ? 88 : 94;
  const skillScore = Math.min(96, 78 + Math.min(allSkills.length, 6) * 3);
  const technologyScore = technologies.length ? 92 : 72;
  const timeScore = isCompact ? 90 : 86;
  const budgetScore = keyword(requirements.budget, ['Free', 'Below']) ? 91 : 94;
  const scopeNote = isCompact ? 'The scope is intentionally an MVP: focus on one user flow and a small feature set first.' : 'The available time supports an MVP with a focused first release.';
  const ideas = titles.map((title, index) => ({
    title,
    description: `A focused ${requirements.projectType.toLowerCase()} for ${focus.label}. It helps users with ${index % 2 ? problemTwo : problemOne} and supports your objective: ${objective}.`,
    problem: `Users in ${requirements.domain} often face ${index % 2 ? problemTwo : problemOne}, while existing solutions can be difficult to access or use consistently.`,
    solution: `Build a simple, user-first ${focus.label} platform with a clear workflow, practical recommendations, and progress tracking. Start with an MVP, validate it with real users, then expand only the highest-value features.`,
    targetUsers: [`${requirements.domain} users`, 'Students and early adopters', 'Community or organization coordinators'],
    domain: requirements.domain,
    technologyStack: technologies.length ? technologies : ['HTML', 'CSS', 'JavaScript'],
    requiredSkills: allSkills.length ? allSkills.slice(0, 8) : ['HTML', 'CSS', 'JavaScript'],
    difficulty,
    estimatedDuration: duration,
    estimatedBudget: requirements.budget,
    recommendedTeamSize: team,
    keyFeatures: focus.features,
    innovation: `Combines a focused ${requirements.domain} workflow with an MVP scope designed for ${requirements.experienceLevel.toLowerCase()} developers.`,
    industryRelevance: `${requirements.domain} organizations increasingly need accessible digital tools that solve a narrowly defined user problem.`,
    commercialPotential: 'Can begin as a college MVP, then offer premium features or organization subscriptions after user validation.',
    scalability: 'Start with one user group and location, then add integrations, analytics, and multi-organization support.',
    expectedOutcome: 'A working portfolio-ready MVP, user feedback, and a clear foundation for a larger final-year or startup project.',
    personalizedMatch: { overallScore: scores[index], skillMatch: Math.max(70, skillScore - index * 2), technologyMatch: Math.max(70, technologyScore - index * 2), domainMatch: Math.max(78, 96 - index * 3), timeCompatibility: Math.max(75, timeScore - index * 2), budgetCompatibility: Math.max(78, budgetScore - index), teamCompatibility: Math.max(78, teamScore - index) },
    whyThisMatchesYou: [`Uses your selected skills: ${allSkills.slice(0, 4).join(', ') || 'foundational web skills'}.`, `Fits a ${team.toLowerCase()} setup and your ${requirements.availableTime} timeline.`, `Designed for a ${requirements.experienceLevel.toLowerCase()}-appropriate MVP within ${requirements.budget}.`, `Directly aligns with your objective: ${objective}.`],
    potentialChallenges: [scopeNote, 'Collecting real feedback from target users may take time.', 'Avoid adding advanced features before the core workflow is validated.'],
    recommendedImprovements: ['Build the smallest working version first.', 'Interview 5–10 target users before expanding features.', 'Add analytics only after the main workflow is stable.']
  }));
  return { userProfileSummary: { skillLevel: requirements.experienceLevel, mainSkills: allSkills, preferredTechnologies: requirements.preferredTechnologies, domain: requirements.domain, teamSize: requirements.teamSize, availableTime: requirements.availableTime, budget: requirements.budget }, ideas };
}
