import AppError from '../utils/AppError.js';

const allowedDomains = [
  'Healthcare', 'Education', 'Finance', 'Agriculture', 'Cybersecurity',
  'E-commerce', 'Environment', 'Transportation', 'Social Impact', 'Entertainment', 'Other'
];

const allowedTargetUsers = [
  'Students', 'Teachers / Educators', 'Developers', 'Researchers', 'Businesses',
  'Healthcare Professionals', 'Farmers', 'Government Organizations', 'General Public', 'Other'
];

export const validateProblemStatementRequest = (body) => {
  const errors = {};

  if (!body.projectIdea?.trim() || body.projectIdea.trim().length > 1000) {
    errors.projectIdea = 'Project idea is required (maximum 1,000 characters).';
  }

  if (!body.domain || !allowedDomains.includes(body.domain)) {
    errors.domain = 'Please choose a valid project domain.';
  }

  if (!body.targetUsers || !body.targetUsers.trim()) {
    errors.targetUsers = 'Target users selection is required.';
  }

  if (!body.problem?.trim() || body.problem.trim().length > 1000) {
    errors.problem = 'Problem / pain point description is required (maximum 1,000 characters).';
  }

  if ((body.existingSolution || '').length > 1000) {
    errors.existingSolution = 'Existing solution text must be no more than 1,000 characters.';
  }

  if ((body.mainObjective || '').length > 1000) {
    errors.mainObjective = 'Main objective text must be no more than 1,000 characters.';
  }

  if (Object.keys(errors).length) {
    throw new AppError('Validation failed.', 400, errors);
  }

  return {
    projectIdea: body.projectIdea.trim(),
    domain: body.domain,
    targetUsers: body.targetUsers.trim(),
    problem: body.problem.trim(),
    existingSolution: (body.existingSolution || '').trim(),
    mainObjective: (body.mainObjective || '').trim(),
    refinementOption: (body.refinementOption || 'standard').trim()
  };
};

export const generateProblemStatementService = async (inputs) => {
  const { projectIdea, domain, targetUsers, problem, existingSolution, mainObjective, refinementOption } = inputs;

  // Generate structured, context-specific problem statement details
  const title = deriveTitle(projectIdea, domain);
  const formattedUsers = targetUsers;
  
  const generatedProblemStatement = constructProblemStatementText(inputs);
  const keyProblems = extractKeyProblems(inputs);
  const objectives = constructObjectives(inputs);
  const proposedSolution = constructProposedSolution(inputs);
  const expectedOutcome = constructExpectedOutcome(inputs);

  return {
    projectTitle: title,
    problemStatement: generatedProblemStatement,
    keyProblems,
    objectives,
    targetUsers: formattedUsers,
    proposedSolution,
    expectedOutcome,
    domain,
    refinementOption
  };
};

function deriveTitle(idea, domain) {
  const cleaned = idea.replace(/[.!?]+$/, '').trim();
  const words = cleaned.split(/\s+/);
  let coreName = words.slice(0, 6).join(' ');
  if (coreName.length < 5) coreName = `${domain} Intelligence System`;
  return `${coreName.charAt(0).toUpperCase() + coreName.slice(1)}`;
}

function constructProblemStatementText({ projectIdea, domain, targetUsers, problem, existingSolution, refinementOption }) {
  let styleIntro = '';
  if (refinementOption === 'technical') {
    styleIntro = `From a technical architecture perspective in the ${domain} domain, `;
  } else if (refinementOption === 'concise') {
    styleIntro = `In the ${domain} sector, `;
  } else if (refinementOption === 'research-oriented') {
    styleIntro = `Empirical observation in ${domain.toLowerCase()} indicates that `;
  } else if (refinementOption === 'hackathon-oriented') {
    styleIntro = `A major operational challenge for ${targetUsers} is that `;
  } else if (refinementOption === 'simpler') {
    styleIntro = `For many ${targetUsers}, `;
  } else {
    styleIntro = `In the ${domain.toLowerCase()} domain, `;
  }

  const userFocus = `${targetUsers.toLowerCase()}`;
  const painCore = problem.endsWith('.') ? problem.slice(0, -1) : problem;

  const currentApproachText = existingSolution
    ? `Currently, alternative solutions rely on ${existingSolution.toLowerCase()}, which often lack efficiency, scalability, and seamless user accessibility.`
    : `Existing manual or legacy methods for managing this process are fragmented, error-prone, and inefficient for modern requirements.`;

  const impactText = `This gap directly impacts ${userFocus} by increasing operational overhead, reducing productivity, and delaying timely decisions.`;

  const proposalText = `Therefore, there is an essential need for a structured solution such as "${projectIdea.slice(0, 80)}" that directly addresses this problem through automated, reliable, and user-centric mechanisms.`;

  return `${styleIntro}${userFocus} frequently encounter severe difficulties due to ${painCore.toLowerCase()}. ${currentApproachText} ${impactText} ${proposalText}`;
}

function extractKeyProblems({ problem, existingSolution, domain, targetUsers }) {
  const items = [];
  const cleanProblem = problem.trim();

  items.push(`Inability for ${targetUsers.toLowerCase()} to efficiently handle: ${cleanProblem.slice(0, 90)}.`);

  if (existingSolution) {
    items.push(`Current workarounds (${existingSolution.slice(0, 60)}) present significant usability bottlenecks and manual friction.`);
  } else {
    items.push(`Lack of an integrated, automated tool leading to time-consuming manual workflows.`);
  }

  items.push(`Absence of real-time monitoring, structured insights, or decision support tailored for ${domain.toLowerCase()}.`);
  items.push(`Limited scalability and accessibility preventing widespread adoption among ${targetUsers.toLowerCase()}.`);

  return items;
}

function constructObjectives({ projectIdea, mainObjective, domain, targetUsers }) {
  const objectives = [];

  const mainGoal = mainObjective ? mainObjective.slice(0, 100) : projectIdea.slice(0, 100);

  objectives.push(`To develop a scalable, user-friendly system that addresses ${mainGoal.toLowerCase()}.`);
  objectives.push(`To analyze and resolve core bottlenecks currently faced by ${targetUsers.toLowerCase()} in the ${domain.toLowerCase()} domain.`);
  objectives.push(`To automate data processing and workflow execution to minimize manual error and latency.`);
  objectives.push(`To provide actionable insights and structured reporting for enhanced decision-making.`);
  objectives.push(`To evaluate system performance and user satisfaction through rigorous testing and feedback loops.`);

  return objectives;
}

function constructProposedSolution({ projectIdea, mainObjective, domain }) {
  const ideaText = projectIdea.trim();
  const objText = mainObjective ? ` specifically aimed at ${mainObjective.toLowerCase()}` : '';
  return `The proposed system introduces an innovative ${domain.toLowerCase()} solution: ${ideaText}${objText}. By leveraging modern software architecture and streamlined user interfaces, the system replaces inefficient workflows with automated processing, real-time data access, and intuitive management capabilities.`;
}

function constructExpectedOutcome({ targetUsers, domain }) {
  return `The deployment of this project will empower ${targetUsers.toLowerCase()} with a reliable, efficient digital platform. Expected impacts include significantly reduced manual processing effort, improved operational accuracy, enhanced user engagement, and a scalable framework for future extensions within the ${domain.toLowerCase()} industry.`;
}
