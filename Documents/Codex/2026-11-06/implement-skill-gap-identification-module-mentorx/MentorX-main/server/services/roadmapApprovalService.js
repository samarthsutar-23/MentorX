import Task from '../models/Task.js';
import Milestone from '../models/Milestone.js';
import { parseDateOnly } from './projectProgressService.js';

const same = (left, right) => String(left) === String(right);
const dateOrNull = (value) => {
  if (!value) return null;
  try { return parseDateOnly(value); } catch { return null; }
};
const only = (items) => items.length === 1 ? items[0] : null;

// Copies a reviewed plan into the pre-existing execution records. Existing matching
// records retain their execution data; only newly materialized work starts as Todo.
export const materializeApprovedRoadmap = async ({ project, roadmap }) => {
  const plan = roadmap.roadmap;
  const existingTasks = await Task.find({ project: project._id });
  const existingMilestones = await Milestone.find({ project: project._id });
  const roadmapId = roadmap._id;
  const phaseByRoadmapId = new Map();
  let phasesCreated = 0; let phasesLinked = 0;

  for (const [index, phase] of plan.phases.entries()) {
    let target = project.phases.find((item) => same(item.roadmapId, roadmapId) && item.roadmapPhaseId === phase.phaseId);
    if (!target) target = only(project.phases.filter((item) => item.name.trim().toLowerCase() === phase.name.trim().toLowerCase()));
    if (!target) {
      project.phases.push({ name: phase.name, description: phase.description, order: index, roadmapId, roadmapPhaseId: phase.phaseId });
      target = project.phases[project.phases.length - 1]; phasesCreated += 1;
    } else if (!target.roadmapId) {
      // Linking a uniquely matching phase is safe and preserves its existing work items.
      target.roadmapId = roadmapId; target.roadmapPhaseId = phase.phaseId; phasesLinked += 1;
    }
    phaseByRoadmapId.set(phase.phaseId, target._id);
  }
  if (phasesCreated || phasesLinked) await project.save();

  const milestoneByRoadmapId = new Map();
  let milestonesCreated = 0;
  for (const phase of plan.phases) {
    for (const milestone of phase.milestones || []) {
      const phaseId = phaseByRoadmapId.get(phase.phaseId);
      let target = existingMilestones.find((item) => same(item.roadmapId, roadmapId) && item.roadmapMilestoneId === milestone.milestoneId);
      if (!target) target = only(existingMilestones.filter((item) => same(item.phase, phaseId) && item.title.trim().toLowerCase() === milestone.name.trim().toLowerCase()));
      if (!target) {
        target = await Milestone.create({ project: project._id, phase: phaseId, title: milestone.name, description: milestone.description, dueDate: dateOrNull(milestone.targetDate), roadmapId, roadmapMilestoneId: milestone.milestoneId });
        existingMilestones.push(target); milestonesCreated += 1;
      } else if (!target.roadmapId) {
        target.roadmapId = roadmapId; target.roadmapMilestoneId = milestone.milestoneId; await target.save();
      }
      milestoneByRoadmapId.set(milestone.milestoneId, target._id);
    }
  }

  const milestoneForTask = new Map();
  for (const phase of plan.phases) for (const milestone of phase.milestones || []) for (const taskId of milestone.relatedTasks || []) milestoneForTask.set(taskId, milestone.milestoneId);
  const taskByRoadmapId = new Map(); const createdTasks = [];
  let tasksCreated = 0; let tasksLinked = 0;
  for (const phase of plan.phases) {
    const phaseId = phaseByRoadmapId.get(phase.phaseId);
    for (const task of phase.tasks) {
      let target = existingTasks.find((item) => same(item.roadmapId, roadmapId) && item.roadmapTaskId === task.taskId);
      if (!target) target = only(existingTasks.filter((item) => same(item.phase, phaseId) && item.title.trim().toLowerCase() === task.title.trim().toLowerCase()));
      if (!target) {
        target = await Task.create({ project: project._id, title: task.title, description: task.description, phase: phaseId, milestone: milestoneByRoadmapId.get(milestoneForTask.get(task.taskId)) || null, status: 'Todo', dueDate: dateOrNull(task.dueDate), assignee: null, dependencies: [], roadmapId, roadmapTaskId: task.taskId });
        existingTasks.push(target); createdTasks.push({ target, task }); tasksCreated += 1;
      } else if (!target.roadmapId) {
        // Preserve status, dates, assignments, and dependencies on manually maintained tasks.
        target.roadmapId = roadmapId; target.roadmapTaskId = task.taskId; await target.save(); tasksLinked += 1;
      }
      taskByRoadmapId.set(task.taskId, target._id);
    }
  }
  for (const { target, task } of createdTasks) {
    target.dependencies = task.dependencies.map((dependency) => taskByRoadmapId.get(dependency)).filter(Boolean);
    await target.save();
  }
  return { phasesCreated, milestonesCreated, tasksCreated, tasksLinked };
};
