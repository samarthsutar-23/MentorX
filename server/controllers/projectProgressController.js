import mongoose from 'mongoose';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Milestone from '../models/Milestone.js';
import ProjectRoadmap from '../models/ProjectRoadmap.js';
import AppError from '../utils/AppError.js';
import { calculateProjectProgress, formatDateOnly, parseDateOnly, validateDependencyGraph, validatePhaseUpdate, validateStatus, validId } from '../services/projectProgressService.js';
import { materializeApprovedRoadmap } from '../services/roadmapApprovalService.js';

const projectForOwner = async (projectId, ownerId) => {
  if (!validId(projectId)) throw new AppError('Project not found.', 404);
  const project = await Project.findOne({ _id: projectId, owner: ownerId });
  if (!project) throw new AppError('Project not found.', 404);
  return project;
};
const phaseExists = (project, phaseId) => project.phases.some((phase) => String(phase._id) === String(phaseId));
const assertPhase = (project, phaseId) => {
  if (!validId(phaseId) || !phaseExists(project, phaseId)) throw new AppError('Choose a phase from this project.', 400);
};
const normalizeTitle = (value, max, label) => {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new AppError(`${label} is required and must be no more than ${max} characters.`, 400);
  return value.trim();
};
const normalizeDescription = (value, max) => {
  if (typeof value !== 'string' && value !== undefined && value !== null) throw new AppError('Description must be text.', 400);
  const description = (value || '').trim();
  if (description.length > max) throw new AppError(`Description must be no more than ${max} characters.`, 400);
  return description;
};
const normalizeDependencies = (value) => {
  if (!Array.isArray(value)) throw new AppError('Dependencies must be an array of task IDs.', 400);
  if (value.some((id) => !validId(id))) throw new AppError('A dependency ID is invalid.', 400);
  return [...new Set(value.map(String))];
};
const taskResponse = (task) => ({ ...task.toObject(), dueDate: formatDateOnly(task.dueDate) });
const milestoneResponse = (milestone) => ({ ...milestone.toObject(), dueDate: formatDateOnly(milestone.dueDate) });
const validateMilestoneReference = async (project, milestoneId, phaseId) => {
  if (!milestoneId) return null;
  if (!validId(milestoneId)) throw new AppError('Milestone ID is invalid.', 400);
  const milestone = await Milestone.findOne({ _id: milestoneId, project: project._id });
  if (!milestone) throw new AppError('Milestones must belong to this project.', 400);
  if (String(milestone.phase) !== String(phaseId)) throw new AppError('Task and milestone must belong to the same phase.', 400);
  return milestone._id;
};
const validateAssignee = (assigneeId, project) => {
  if (!assigneeId) return null;
  if (!validId(assigneeId) || String(assigneeId) !== String(project.owner)) throw new AppError('Only the project owner can be assigned to tasks.', 400);
  return project.owner;
};

export const getProjectProgress = async (req, res, next) => {
  try {
    const project = await projectForOwner(req.params.projectId, req.user._id);
    const approvedRoadmap = await ProjectRoadmap.findOne({ userId: req.user._id, projectId: project._id, status: 'approved' }).sort({ version: -1 });
    const draftRoadmap = approvedRoadmap ? null : await ProjectRoadmap.findOne({ userId: req.user._id, projectId: project._id, status: 'draft' }).sort({ version: -1 });
    if (approvedRoadmap && !(await Task.exists({ project: project._id, roadmapId: approvedRoadmap._id }))) await materializeApprovedRoadmap({ project, roadmap: approvedRoadmap });
    const [tasks, milestones] = await Promise.all([
      Task.find({ project: project._id }).sort({ createdAt: 1 }),
      Milestone.find({ project: project._id }).sort({ createdAt: 1 })
    ]);
    const roadmap = approvedRoadmap || draftRoadmap;
    res.status(200).json({ success: true, roadmap: roadmap ? { _id: roadmap._id, title: roadmap.title, version: roadmap.version, status: roadmap.status, approvedAt: approvedRoadmap?.updatedAt || null } : null, ...calculateProjectProgress({ project, tasks, milestones, owner: req.user }) });
  } catch (error) { next(error); }
};

export const updateProjectPhases = async (req, res, next) => {
  try {
    const project = await projectForOwner(req.params.projectId, req.user._id);
    const [tasks, milestones] = await Promise.all([Task.find({ project: project._id }), Milestone.find({ project: project._id })]);
    project.phases = validatePhaseUpdate(project, req.body.phases, req.body.removedPhaseIds, tasks, milestones);
    await project.save();
    res.status(200).json({ success: true, message: 'Project phases updated.', phases: project.phases });
  } catch (error) { next(error); }
};

export const createTask = async (req, res, next) => {
  try {
    const project = await projectForOwner(req.params.projectId, req.user._id);
    assertPhase(project, req.body.phase);
    const dependencies = normalizeDependencies(req.body.dependencies ?? []);
    const candidateId = new mongoose.Types.ObjectId();
    const tasks = await Task.find({ project: project._id });
    validateDependencyGraph(tasks, candidateId, dependencies);
    const milestone = await validateMilestoneReference(project, req.body.milestone, req.body.phase);
    const task = await Task.create({
      _id: candidateId, project: project._id, title: normalizeTitle(req.body.title, 160, 'Task title'),
      description: normalizeDescription(req.body.description, 1000), phase: req.body.phase, milestone,
      status: req.body.status === undefined ? 'Todo' : validateStatus(req.body.status),
      dueDate: parseDateOnly(req.body.dueDate), assignee: validateAssignee(req.body.assignee, project), dependencies
    });
    res.status(201).json({ success: true, message: 'Task created.', task: taskResponse(task) });
  } catch (error) { next(error); }
};

export const updateTask = async (req, res, next) => {
  try {
    const project = await projectForOwner(req.params.projectId, req.user._id);
    if (!validId(req.params.taskId)) throw new AppError('Task not found.', 404);
    const task = await Task.findOne({ _id: req.params.taskId, project: project._id });
    if (!task) throw new AppError('Task not found.', 404);
    const proposed = { phase: req.body.phase ?? task.phase, milestone: req.body.milestone !== undefined ? req.body.milestone : task.milestone, dependencies: req.body.dependencies !== undefined ? normalizeDependencies(req.body.dependencies) : task.dependencies.map(String) };
    assertPhase(project, proposed.phase);
    const milestone = await validateMilestoneReference(project, proposed.milestone, proposed.phase);
    const tasks = await Task.find({ project: project._id });
    validateDependencyGraph(tasks, task._id, proposed.dependencies);
    if (req.body.title !== undefined) task.title = normalizeTitle(req.body.title, 160, 'Task title');
    if (req.body.description !== undefined) task.description = normalizeDescription(req.body.description, 1000);
    task.phase = proposed.phase;
    task.milestone = milestone;
    if (req.body.status !== undefined) task.status = validateStatus(req.body.status);
    if (req.body.dueDate !== undefined) task.dueDate = parseDateOnly(req.body.dueDate);
    if (req.body.assignee !== undefined) task.assignee = validateAssignee(req.body.assignee, project);
    task.dependencies = proposed.dependencies;
    await task.save();
    res.status(200).json({ success: true, message: 'Task updated.', task: taskResponse(task) });
  } catch (error) { next(error); }
};

export const deleteTask = async (req, res, next) => {
  try {
    const project = await projectForOwner(req.params.projectId, req.user._id);
    if (!validId(req.params.taskId)) throw new AppError('Task not found.', 404);
    const task = await Task.findOne({ _id: req.params.taskId, project: project._id });
    if (!task) throw new AppError('Task not found.', 404);
    if (await Task.exists({ project: project._id, dependencies: task._id })) throw new AppError('This task is a dependency of another task. Update those tasks first.', 400);
    await task.deleteOne();
    res.status(200).json({ success: true, message: 'Task deleted.' });
  } catch (error) { next(error); }
};

export const createMilestone = async (req, res, next) => {
  try {
    const project = await projectForOwner(req.params.projectId, req.user._id);
    assertPhase(project, req.body.phase);
    const milestone = await Milestone.create({ project: project._id, phase: req.body.phase, title: normalizeTitle(req.body.title, 120, 'Milestone title'), description: normalizeDescription(req.body.description, 500), dueDate: parseDateOnly(req.body.dueDate) });
    res.status(201).json({ success: true, message: 'Milestone created.', milestone: milestoneResponse(milestone) });
  } catch (error) { next(error); }
};

export const updateMilestone = async (req, res, next) => {
  try {
    const project = await projectForOwner(req.params.projectId, req.user._id);
    if (!validId(req.params.milestoneId)) throw new AppError('Milestone not found.', 404);
    const milestone = await Milestone.findOne({ _id: req.params.milestoneId, project: project._id });
    if (!milestone) throw new AppError('Milestone not found.', 404);
    const phase = req.body.phase ?? milestone.phase;
    assertPhase(project, phase);
    if (String(phase) !== String(milestone.phase) && await Task.exists({ project: project._id, milestone: milestone._id })) throw new AppError('Move or unassign this milestone’s tasks before changing its phase.', 400);
    if (req.body.title !== undefined) milestone.title = normalizeTitle(req.body.title, 120, 'Milestone title');
    if (req.body.description !== undefined) milestone.description = normalizeDescription(req.body.description, 500);
    milestone.phase = phase;
    if (req.body.dueDate !== undefined) milestone.dueDate = parseDateOnly(req.body.dueDate);
    await milestone.save();
    res.status(200).json({ success: true, message: 'Milestone updated.', milestone: milestoneResponse(milestone) });
  } catch (error) { next(error); }
};

export const deleteMilestone = async (req, res, next) => {
  try {
    const project = await projectForOwner(req.params.projectId, req.user._id);
    if (!validId(req.params.milestoneId)) throw new AppError('Milestone not found.', 404);
    const milestone = await Milestone.findOne({ _id: req.params.milestoneId, project: project._id });
    if (!milestone) throw new AppError('Milestone not found.', 404);
    if (await Task.exists({ project: project._id, milestone: milestone._id })) throw new AppError('This milestone has tasks. Unassign or move them first.', 400);
    await milestone.deleteOne();
    res.status(200).json({ success: true, message: 'Milestone deleted.' });
  } catch (error) { next(error); }
};
