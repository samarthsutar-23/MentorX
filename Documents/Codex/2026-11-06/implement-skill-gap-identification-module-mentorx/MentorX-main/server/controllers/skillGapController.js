import mongoose from 'mongoose';
import Project from '../models/Project.js';
import ProjectRoadmap from '../models/ProjectRoadmap.js';
import Task from '../models/Task.js';
import SkillGapAnalysis from '../models/SkillGapAnalysis.js';
import AppError from '../utils/AppError.js';
import { calculateSkillGap, generateGapRecommendations, inferRequiredSkills, validateRequiredSkills } from '../services/skillGapService.js';

const projectForOwner = async (projectId, ownerId) => {
  if (!mongoose.isValidObjectId(projectId)) throw new AppError('Project not found.', 404);
  const project = await Project.findOne({ _id: projectId, owner: ownerId });
  if (!project) throw new AppError('Project not found.', 404);
  return project;
};

const collectContext = async (project) => {
  const [tasks, roadmaps] = await Promise.all([
    Task.find({ project: project._id }).sort({ dueDate: 1, createdAt: 1 }),
    ProjectRoadmap.find({ projectId: project._id, userId: project.owner, status: { $in: ['approved', 'draft'] } }).sort({ version: -1 }).limit(1)
  ]);
  const roadmap = roadmaps[0];
  const phases = Array.isArray(roadmap?.roadmap?.phases) ? roadmap.roadmap.phases : project.phases || [];
  return { tasks, phases, roadmap };
};

const makeAnalysis = async ({ project, user, requestedSkills, extraRequirements, priorVersion = 0 }) => {
  const { tasks, phases, roadmap } = await collectContext(project);
  let requiredSkills;
  let aiRequirementError = '';
  if (requestedSkills !== undefined) requiredSkills = validateRequiredSkills(requestedSkills);
  else {
    try { requiredSkills = await inferRequiredSkills({ project, phases, tasks, extraRequirements }); }
    catch (error) {
      aiRequirementError = error.message;
      const seeded = [...(project.techStack || []), ...phases.flatMap((phase) => phase.requiredSkills || []), ...tasks.flatMap((task) => task.requiredSkills || [])];
      requiredSkills = validateRequiredSkills(seeded.map((name) => ({ name, category: 'Technical', requiredLevel: 'Intermediate', importance: 'Medium', reason: 'Found in the saved project technology stack or roadmap.' })));
      if (!requiredSkills.length) throw new AppError('Could not identify skills automatically. Add required skills to the project or retry when AI is available.', 503, { ai: aiRequirementError });
    }
  }
  if (!requiredSkills.length) throw new AppError('Add at least one required skill before analyzing.', 400);
  const result = calculateSkillGap({ requiredSkills, member: user, tasks });
  const recommendations = await generateGapRecommendations({ project, analysis: result });
  const snapshot = {
    projectTitle: project.title,
    projectDescription: project.description,
    problemStatement: '', domain: '', objectives: [], features: [], complexity: '',
    technologyStack: project.techStack || [], phases,
    tasks: tasks.map((task) => ({ title: task.title, description: task.description, status: task.status, dueDate: task.dueDate })),
    teamSource: 'Project owner profile only; the application has no persisted team membership model.',
    extraRequirements: extraRequirements || '',
    profileEvidence: 'Skills are self-reported strings and unverified; profile experience is a broad, self-reported level.',
  };
  const saved = await SkillGapAnalysis.create({
    userId: user._id, projectId: project._id, teamId: null,
    ...result, recommendations, scoringVersion: 1, analysisVersion: priorVersion + 1, inputSnapshot: snapshot,
  });
  return { analysis: saved, aiRequirementError };
};

export const analyzeSkillGap = async (req, res, next) => {
  try {
    const project = await projectForOwner(req.body.projectId, req.user._id);
    const latest = await SkillGapAnalysis.findOne({ userId: req.user._id, projectId: project._id }).sort({ analysisVersion: -1 });
    const { analysis, aiRequirementError } = await makeAnalysis({ project, user: req.user, requestedSkills: req.body.requiredSkills, extraRequirements: req.body.additionalInformation, priorVersion: latest?.analysisVersion || 0 });
    res.status(201).json({ success: true, analysis, aiRequirementError });
  } catch (error) { next(error); }
};

export const getProjectSkillGap = async (req, res, next) => {
  try {
    const project = await projectForOwner(req.params.projectId, req.user._id);
    const analysis = await SkillGapAnalysis.findOne({ userId: req.user._id, projectId: project._id }).sort({ analysisVersion: -1 });
    res.json({ success: true, analysis });
  } catch (error) { next(error); }
};

export const getSkillGapAnalysis = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.analysisId)) throw new AppError('Analysis not found.', 404);
    const analysis = await SkillGapAnalysis.findOne({ _id: req.params.analysisId, userId: req.user._id });
    if (!analysis) throw new AppError('Analysis not found.', 404);
    res.json({ success: true, analysis });
  } catch (error) { next(error); }
};

export const updateSkillGapSkills = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.analysisId)) throw new AppError('Analysis not found.', 404);
    const prior = await SkillGapAnalysis.findOne({ _id: req.params.analysisId, userId: req.user._id });
    if (!prior) throw new AppError('Analysis not found.', 404);
    const project = await projectForOwner(prior.projectId, req.user._id);
    const { analysis } = await makeAnalysis({ project, user: req.user, requestedSkills: req.body.requiredSkills, extraRequirements: prior.inputSnapshot?.extraRequirements, priorVersion: prior.analysisVersion });
    res.json({ success: true, analysis });
  } catch (error) { next(error); }
};

export const regenerateSkillGap = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.analysisId)) throw new AppError('Analysis not found.', 404);
    const prior = await SkillGapAnalysis.findOne({ _id: req.params.analysisId, userId: req.user._id });
    if (!prior) throw new AppError('Analysis not found.', 404);
    const project = await projectForOwner(prior.projectId, req.user._id);
    const { analysis, aiRequirementError } = await makeAnalysis({ project, user: req.user, requestedSkills: req.body?.useAi === false ? prior.requiredSkills : undefined, extraRequirements: prior.inputSnapshot?.extraRequirements, priorVersion: prior.analysisVersion });
    res.json({ success: true, analysis, aiRequirementError });
  } catch (error) { next(error); }
};

export const getSkillGapRecommendations = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.analysisId)) throw new AppError('Analysis not found.', 404);
    const analysis = await SkillGapAnalysis.findOne({ _id: req.params.analysisId, userId: req.user._id });
    if (!analysis) throw new AppError('Analysis not found.', 404);
    res.json({ success: true, recommendations: analysis.recommendations });
  } catch (error) { next(error); }
};
