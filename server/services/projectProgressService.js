import mongoose from 'mongoose';
import AppError from '../utils/AppError.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const STATUSES = ['Todo', 'In Progress', 'Blocked', 'Completed'];

export const parseDateOnly = (value) => {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AppError('Dates must use YYYY-MM-DD format.', 400);
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new AppError('Enter a valid calendar date.', 400);
  return date;
};

export const formatDateOnly = (value) => value ? new Date(value).toISOString().slice(0, 10) : null;
export const percentFor = (tasks) => tasks.length ? Math.round(tasks.filter((task) => task.status === 'Completed').length / tasks.length * 100) : null;
export const validateStatus = (status) => {
  if (!STATUSES.includes(status)) throw new AppError('Invalid task status.', 400);
  return status;
};
export const idEquals = (left, right) => String(left) === String(right);

export function validateDependencyGraph(tasks, taskId, proposedDependencies) {
  const graph = new Map(tasks.map((task) => [String(task._id), task.dependencies.map(String)]));
  const currentId = String(taskId);
  const deps = [...new Set(proposedDependencies.map(String))];
  if (deps.includes(currentId)) throw new AppError('A task cannot depend on itself.', 400);
  const taskIds = new Set(graph.keys());
  if (deps.some((id) => !taskIds.has(id))) throw new AppError('Dependencies must belong to the same project.', 400);
  graph.set(currentId, deps);
  const visiting = new Set();
  const visited = new Set();
  const visit = (id) => {
    if (visiting.has(id)) throw new AppError('Task dependencies cannot contain a cycle.', 400);
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of graph.get(id) || []) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of graph.keys()) visit(id);
}

export const validId = (value) => mongoose.isValidObjectId(value);

export function calculateProjectProgress({ project, tasks, milestones, owner }) {
  const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  const taskMap = new Map(tasks.map((task) => [String(task._id), task]));
  const viewTask = (task) => {
    const waitingOnDependencies = task.status !== 'Completed' && task.dependencies.some((id) => taskMap.get(String(id))?.status !== 'Completed');
    const dueDay = task.dueDate ? Date.UTC(task.dueDate.getUTCFullYear(), task.dueDate.getUTCMonth(), task.dueDate.getUTCDate()) : null;
    return {
      _id: task._id, title: task.title, description: task.description, phase: task.phase,
      milestone: task.milestone, status: task.status, dueDate: formatDateOnly(task.dueDate),
      assignee: task.assignee ? { _id: owner._id, name: owner.name } : null,
      dependencies: task.dependencies, waitingOnDependencies,
      overdue: task.status !== 'Completed' && dueDay !== null && dueDay < today
    };
  };
  const tasksFor = (predicate) => tasks.filter(predicate);
  const summarize = (list) => ({ percent: percentFor(list), completedTasks: list.filter((task) => task.status === 'Completed').length, totalTasks: list.length });
  const viewedTasks = tasks.map(viewTask);
  const overdueTasks = viewedTasks.filter((task) => task.overdue);
  const blockedTasks = viewedTasks.filter((task) => task.status === 'Blocked');
  const waitingTasks = viewedTasks.filter((task) => task.waitingOnDependencies);
  const ownerTasks = tasksFor((task) => task.assignee && idEquals(task.assignee, owner._id));
  const statusCounts = Object.fromEntries(STATUSES.map((status) => [status, ownerTasks.filter((task) => task.status === status).length]));
  const phases = (project.phases || []).slice().sort((a, b) => a.order - b.order).map((phase) => ({ _id: phase._id, name: phase.name, description: phase.description, order: phase.order, ...summarize(tasksFor((task) => idEquals(task.phase, phase._id))) }));
  const milestoneViews = milestones.map((milestone) => ({ _id: milestone._id, title: milestone.title, description: milestone.description, phase: milestone.phase, dueDate: formatDateOnly(milestone.dueDate), ...summarize(tasksFor((task) => idEquals(task.milestone, milestone._id))) }));
  const insights = [
    ...overdueTasks.map((task) => ({ type: 'overdue', taskId: task._id, message: `Review overdue task: ${task.title}.` })),
    ...blockedTasks.map((task) => ({ type: 'blocked', taskId: task._id, message: `Unblock task: ${task.title}.` })),
    ...waitingTasks.map((task) => ({ type: 'dependencies', taskId: task._id, message: `Complete dependencies before starting: ${task.title}.` }))
  ];
  return {
    project: { _id: project._id, title: project.title, status: project.status },
    progress: { ...summarize(tasks), overdueTasks: overdueTasks.length, blockedTasks: blockedTasks.length, waitingOnDependencies: waitingTasks.length },
    phases, milestones: milestoneViews, tasks: viewedTasks,
    workload: { owner: { userId: owner._id, name: owner.name, assignedTasks: ownerTasks.length, byStatus: statusCounts }, unassignedTasks: tasks.filter((task) => !task.assignee).length },
    insights
  };
}

export function validatePhaseUpdate(project, phases, removedPhaseIds, tasks, milestones) {
  if (!Array.isArray(phases)) throw new AppError('Phases must be an array.', 400);
  if (!Array.isArray(removedPhaseIds)) throw new AppError('Removed phase IDs must be provided as an array.', 400);
  const existing = new Map(project.phases.map((phase) => [String(phase._id), phase]));
  const seenIds = new Set();
  const seenOrders = new Set();
  const normalized = phases.map((input, index) => {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const order = input.order ?? index;
    if (!name || name.length > 80 || !Number.isInteger(order) || order < 0 || seenOrders.has(order)) throw new AppError('Each phase needs a name and a unique non-negative order.', 400);
    seenOrders.add(order);
    let phaseId;
    if (input._id || input.id) {
      phaseId = String(input._id || input.id);
      if (!existing.has(phaseId) || seenIds.has(phaseId)) throw new AppError('Phase IDs must refer to distinct existing project phases.', 400);
      seenIds.add(phaseId);
    } else {
      phaseId = new mongoose.Types.ObjectId();
    }
    const description = typeof input.description === 'string' ? input.description.trim() : '';
    if (description.length > 500) throw new AppError('Phase description must be no more than 500 characters.', 400);
    return { _id: phaseId, name, description, order };
  });
  const removedSet = new Set(removedPhaseIds.map(String));
  if (removedSet.size !== removedPhaseIds.length || [...removedSet].some((id) => !existing.has(id))) throw new AppError('Removed phase IDs must refer to distinct existing project phases.', 400);
  const retained = new Set(normalized.filter((phase) => existing.has(String(phase._id))).map((phase) => String(phase._id)));
  const omitted = [...existing.keys()].filter((id) => !retained.has(id));
  if (omitted.some((id) => !removedSet.has(id))) throw new AppError('Existing phases require their IDs to be retained or explicitly listed for removal.', 400);
  if ([...removedSet].some((id) => retained.has(id))) throw new AppError('A phase cannot be retained and removed at the same time.', 400);
  const removed = [...removedSet];
  if (removed.some((id) => tasks.some((task) => idEquals(task.phase, id)) || milestones.some((milestone) => idEquals(milestone.phase, id)))) throw new AppError('A phase referenced by tasks or milestones cannot be removed.', 400);
  return normalized;
}
