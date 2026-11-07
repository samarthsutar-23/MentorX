import AppError from '../utils/AppError.js';
import { generateGeminiText } from './geminiClient.js';

const text = { type: 'string' };
const list = { type: 'array', items: text };
const subtaskSchema = { type: 'object', required: ['title', 'description', 'estimatedDuration', 'requiredSkills', 'expectedResult'], properties: { title: text, description: text, estimatedDuration: { type: 'integer' }, requiredSkills: list, expectedResult: text } };
const taskSchema = { type: 'object', required: ['taskId', 'title', 'description', 'priority', 'estimatedDuration', 'startDate', 'dueDate', 'assignedRole', 'dependencies', 'dependencyExplanation', 'requiredSkills', 'technologies', 'expectedOutput', 'completionCriteria', 'subtasks'], properties: { taskId: text, title: text, description: text, priority: text, estimatedDuration: { type: 'integer' }, startDate: text, dueDate: text, assignedRole: text, dependencies: list, dependencyExplanation: text, requiredSkills: list, technologies: list, expectedOutput: text, completionCriteria: list, subtasks: { type: 'array', items: subtaskSchema } } };
const milestoneSchema = { type: 'object', required: ['milestoneId', 'name', 'description', 'targetDate', 'targetWeek', 'relatedTasks', 'expectedDeliverables', 'completionCriteria'], properties: { milestoneId: text, name: text, description: text, targetDate: text, targetWeek: text, relatedTasks: list, expectedDeliverables: list, completionCriteria: list } };
const phaseSchema = { type: 'object', required: ['phaseId', 'name', 'description', 'objective', 'estimatedStartDate', 'estimatedEndDate', 'estimatedDuration', 'requiredSkills', 'expectedOutput', 'milestones', 'tasks'], properties: { phaseId: text, name: text, description: text, objective: text, estimatedStartDate: text, estimatedEndDate: text, estimatedDuration: { type: 'integer' }, requiredSkills: list, expectedOutput: text, milestones: { type: 'array', items: milestoneSchema }, tasks: { type: 'array', minItems: 1, items: taskSchema } } };
// The provider gets the same direct phase.tasks contract that the validator and frontend use.
const roadmapSchema = { type: 'object', required: ['projectOverview', 'phases', 'weeklyTimeline', 'teamDistribution', 'mvpFeatures', 'futureEnhancements', 'risks', 'finalRecommendations'], properties: {
  projectOverview: { type: 'object', required: ['title', 'objective', 'summary', 'totalDuration', 'complexity', 'developmentApproach'], properties: { title: text, objective: text, summary: text, totalDuration: { type: 'integer' }, complexity: text, developmentApproach: text } },
  phases: { type: 'array', minItems: 1, items: phaseSchema }, weeklyTimeline: { type: 'array', items: { type: 'object' } }, teamDistribution: { type: 'array', items: { type: 'object' } }, mvpFeatures: { type: 'array', items: { type: 'object' } }, futureEnhancements: { type: 'array', items: { type: 'object' } }, risks: { type: 'array', items: { type: 'object' } }, finalRecommendations: list
} };

const clean = (value, max = 2000) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const cleanList = (value, max = 30) => Array.isArray(value) ? value.map((item) => clean(item, 160)).filter(Boolean).slice(0, max) : [];
const object = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};

export const validateRoadmapInput = (body = {}) => {
  const startDate = clean(body.startDate, 20);
  const deadline = clean(body.deadline, 20);
  if (startDate && Number.isNaN(Date.parse(startDate))) throw new AppError('Start date is invalid.', 400);
  if (deadline && Number.isNaN(Date.parse(deadline))) throw new AppError('Deadline is invalid.', 400);
  if (startDate && deadline && new Date(deadline) < new Date(startDate)) throw new AppError('Deadline must be on or after the start date.', 400);
  const dailyHours = body.dailyHours === '' || body.dailyHours === undefined ? null : Number(body.dailyHours);
  if (dailyHours !== null && (!Number.isFinite(dailyHours) || dailyHours <= 0 || dailyHours > 24)) throw new AppError('Daily working hours must be between 1 and 24.', 400);
  const team = Array.isArray(body.team) ? body.team.slice(0, 12).map((member) => ({ name: clean(member?.name, 80), role: clean(member?.role, 80), skills: cleanList(member?.skills, 12), skillLevel: clean(member?.skillLevel, 30), experience: clean(member?.experience, 200) })).filter((member) => member.name || member.role || member.skills.length) : [];
  return { objective: clean(body.objective, 1500), problemStatement: clean(body.problemStatement, 3000), requirements: clean(body.requirements, 5000), targetUsers: clean(body.targetUsers, 1000), availableTime: clean(body.availableTime, 500), startDate, deadline, dailyHours, budget: clean(body.budget, 300), limitations: clean(body.limitations, 2000), team, technologies: cleanList(body.technologies, 40) };
};

const parse = (raw) => { try { return JSON.parse(String(raw).replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim()); } catch { throw new AppError('The AI service returned invalid roadmap JSON. Please retry.', 502); } };
const id = (prefix, index) => `${prefix}${String(index + 1).padStart(2, '0')}`;

export const validateRoadmapResponse = (raw) => {
  const result = object(raw); const overview = object(result.projectOverview);
  if (!clean(overview.title, 160) || !clean(overview.summary) || !Array.isArray(result.phases) || !result.phases.length) throw new AppError('The AI roadmap was incomplete. Please retry.', 502);
  const taskIds = new Set();
  const phases = result.phases.slice(0, 12).map((phase, phaseIndex) => {
    const value = object(phase); const tasks = Array.isArray(value.tasks) ? value.tasks.slice(0, 30).map((task, taskIndex) => {
      const item = object(task); const taskId = clean(item.taskId, 40) || `${id('P', phaseIndex)}-T${String(taskIndex + 1).padStart(2, '0')}`;
      if (taskIds.has(taskId) || !clean(item.title, 180)) throw new AppError('The AI roadmap contained duplicate or invalid tasks. Please retry.', 502); taskIds.add(taskId);
      return { taskId, title: clean(item.title, 180), description: clean(item.description), priority: ['Low', 'Medium', 'High', 'Critical'].includes(item.priority) ? item.priority : 'Medium', estimatedDuration: Math.max(1, Math.min(90, Number(item.estimatedDuration) || 1)), startDate: clean(item.startDate, 30), dueDate: clean(item.dueDate, 30), assignedRole: clean(item.assignedRole, 100), dependencies: cleanList(item.dependencies, 15), dependencyExplanation: clean(item.dependencyExplanation, 500), requiredSkills: cleanList(item.requiredSkills), technologies: cleanList(item.technologies), expectedOutput: clean(item.expectedOutput), completionCriteria: cleanList(item.completionCriteria), status: 'Todo', subtasks: (Array.isArray(item.subtasks) ? item.subtasks : []).slice(0, 10).map((subtask) => ({ title: clean(subtask?.title, 180), description: clean(subtask?.description), estimatedDuration: Math.max(1, Math.min(30, Number(subtask?.estimatedDuration) || 1)), requiredSkills: cleanList(subtask?.requiredSkills), expectedResult: clean(subtask?.expectedResult) })).filter((subtask) => subtask.title) };
    }) : [];
    if (!clean(value.name, 120) || !tasks.length) throw new AppError('Every generated phase must contain a task.', 502);
    return { phaseId: clean(value.phaseId, 40) || id('PH', phaseIndex), name: clean(value.name, 120), description: clean(value.description), objective: clean(value.objective), sequence: phaseIndex + 1, estimatedStartDate: clean(value.estimatedStartDate, 30), estimatedEndDate: clean(value.estimatedEndDate, 30), estimatedDuration: Math.max(1, Number(value.estimatedDuration) || 1), requiredSkills: cleanList(value.requiredSkills), expectedOutput: clean(value.expectedOutput), milestones: (Array.isArray(value.milestones) ? value.milestones : []).slice(0, 8).map((milestone, milestoneIndex) => ({ milestoneId: clean(milestone?.milestoneId, 40) || `${id('PH', phaseIndex)}-M${milestoneIndex + 1}`, name: clean(milestone?.name, 140), description: clean(milestone?.description), targetDate: clean(milestone?.targetDate, 30), targetWeek: clean(milestone?.targetWeek, 30), relatedTasks: cleanList(milestone?.relatedTasks), expectedDeliverables: cleanList(milestone?.expectedDeliverables), completionCriteria: cleanList(milestone?.completionCriteria) })).filter((milestone) => milestone.name), tasks };
  });
  const allIds = new Set(phases.flatMap((phase) => phase.tasks.map((task) => task.taskId)));
  for (const task of phases.flatMap((phase) => phase.tasks)) if (task.dependencies.some((dependency) => dependency === task.taskId || !allIds.has(dependency))) throw new AppError('The AI roadmap included invalid task dependencies. Please retry.', 502);
  const tasksById = new Map(phases.flatMap((phase) => phase.tasks.map((task) => [task.taskId, task])));
  const visiting = new Set(); const visited = new Set();
  const visit = (taskId) => {
    if (visiting.has(taskId)) throw new AppError('The AI roadmap included circular task dependencies. Please retry.', 502);
    if (visited.has(taskId)) return;
    visiting.add(taskId); tasksById.get(taskId).dependencies.forEach(visit); visiting.delete(taskId); visited.add(taskId);
  };
  tasksById.forEach((_, taskId) => visit(taskId));
  return { projectOverview: { title: clean(overview.title, 160), objective: clean(overview.objective), summary: clean(overview.summary), totalDuration: Math.max(1, Number(overview.totalDuration) || 1), startDate: clean(overview.startDate, 30), expectedEndDate: clean(overview.expectedEndDate, 30), complexity: clean(overview.complexity, 40), developmentApproach: clean(overview.developmentApproach, 80) }, phases, weeklyTimeline: Array.isArray(result.weeklyTimeline) ? result.weeklyTimeline.slice(0, 52) : [], teamDistribution: Array.isArray(result.teamDistribution) ? result.teamDistribution.slice(0, 30) : [], mvpFeatures: Array.isArray(result.mvpFeatures) ? result.mvpFeatures.slice(0, 30) : [], futureEnhancements: Array.isArray(result.futureEnhancements) ? result.futureEnhancements.slice(0, 30) : [], risks: Array.isArray(result.risks) ? result.risks.slice(0, 15) : [], finalRecommendations: cleanList(result.finalRecommendations, 15) };
};

export const generateRoadmap = async (context) => {
  const instruction = 'You are a pragmatic delivery planner. Return only valid JSON. Base every phase and task on supplied project evidence; do not invent team members, integrations, research references, or claimed capabilities. Sequence dependencies realistically and allow parallel work only where prerequisites permit. If constraints cannot support the requested scope, say so in finalRecommendations and protect the MVP. Use task IDs in every dependency. Every phase MUST contain a non-empty `tasks` array directly on that phase; do not nest tasks under milestones or any other property. Milestones may reference task IDs through relatedTasks. Do not include chain of thought.';
  const prompt = `Create a personalized, dependency-aware project roadmap. Each phase MUST use this shape: { phaseId, name, description, objective, estimatedStartDate, estimatedEndDate, estimatedDuration, requiredSkills, expectedOutput, milestones: [...], tasks: [at least one task] }. Put every task directly in phase.tasks; never put tasks only inside milestones. Include milestones and concrete tasks/subtasks; week timeline; role recommendations; MVP vs future features; project-specific risks with likelihood, impact, level and mitigation. Each task requires taskId, title, description, priority, estimatedDuration (working days), startDate, dueDate, assignedRole, dependencies, dependencyExplanation, requiredSkills, technologies, expectedOutput, completionCriteria, subtasks. Context: ${JSON.stringify(context)}`;
  const options = { systemInstruction: instruction, responseMimeType: 'application/json', responseJsonSchema: roadmapSchema, temperature: 0.25, maxOutputTokens: 16000 };
  const raw = await generateGeminiText(prompt, options);
  const generated = parse(raw);
  try {
    return validateRoadmapResponse(generated);
  } catch (error) {
    if (!(error instanceof AppError) || error.message !== 'Every generated phase must contain a task.') throw error;
    // Ask the same AI service to repair only an invalid response; no application data is fabricated.
    const repairPrompt = `Repair this AI-generated roadmap so it exactly matches the supplied response schema. Every phase must have a non-empty tasks array directly at phase.tasks. Preserve valid project-specific content, but move or regenerate meaningful tasks from the supplied roadmap where required. Do not add placeholder tasks. Return only the complete repaired JSON object. Roadmap data: ${JSON.stringify(generated)}`;
    const repairedRaw = await generateGeminiText(repairPrompt, options);
    return validateRoadmapResponse(parse(repairedRaw));
  }
};
