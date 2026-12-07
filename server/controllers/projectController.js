import Project from '../models/Project.js';
import TeamMembership from '../models/TeamMembership.js';
import AppError from '../utils/AppError.js';

const cleanList = (items) => Array.isArray(items) ? [...new Set(items.map((item) => String(item).trim()).filter(Boolean))] : [];

export const getMyProjects = async (req, res, next) => {
  try {
    const memberships = await TeamMembership.find({ memberId: req.user._id }).select('projectId');
    const projects = await Project.find({ $or: [{ owner: req.user._id }, { _id: { $in: memberships.map(item => item.projectId) } }] }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, projects });
  } catch (error) { next(error); }
};

export const exploreProjects = async (req, res, next) => {
  try {
    const projects = await Project.find({ owner: { $ne: req.user._id } })
      .populate('owner', 'name college branch experience githubUsername')
      .sort({ createdAt: -1 })
      .limit(50);
    res.status(200).json({ success: true, projects });
  } catch (error) { next(error); }
};

export const createProject = async (req, res, next) => {
  try {
    const { title, description, status } = req.body;
    if (!title?.trim() || !description?.trim()) throw new AppError('Project title and description are required.', 400);
    if (!['Planning', 'In Progress', 'Completed'].includes(status || 'Planning')) throw new AppError('Invalid project status.', 400);
    const project = await Project.create({ owner: req.user._id, title: title.trim(), description: description.trim(), techStack: cleanList(req.body.techStack), status: status || 'Planning' });
    res.status(201).json({ success: true, message: 'Project created successfully.', project });
  } catch (error) { next(error); }
};

export const updateMatchingSettings = async (req, res, next) => {
  try {
    const project = await Project.findOne({ _id: req.params.projectId, owner: req.user._id });
    if (!project) throw new AppError('Project not found.', 404);
    const input = req.body || {};
    const status = input.recruitmentStatus;
    if (status !== undefined && !['open', 'paused', 'closed'].includes(status)) throw new AppError('Invalid recruitment status.', 400);
    const maxTeamSize = input.maxTeamSize === undefined ? project.matching.maxTeamSize : Number(input.maxTeamSize);
    if (!Number.isInteger(maxTeamSize) || maxTeamSize < 1 || maxTeamSize > 100) throw new AppError('Team size must be between 1 and 100.', 400);
    project.matching = { recruitmentStatus: status ?? project.matching.recruitmentStatus, maxTeamSize, expectedCommitment: String(input.expectedCommitment ?? project.matching.expectedCommitment).trim().slice(0, 120), domain: String(input.domain ?? project.matching.domain).trim().slice(0, 100) };
    await project.save();
    res.json({ success: true, project, message: 'Recruitment settings saved.' });
  } catch (error) { next(error); }
};
