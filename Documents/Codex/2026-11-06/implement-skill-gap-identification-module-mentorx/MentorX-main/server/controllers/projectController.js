import Project from '../models/Project.js';
import AppError from '../utils/AppError.js';

const cleanList = (items) => Array.isArray(items) ? [...new Set(items.map((item) => String(item).trim()).filter(Boolean))] : [];

export const getMyProjects = async (req, res, next) => {
  try { const projects = await Project.find({ owner: req.user._id }).sort({ createdAt: -1 }); res.status(200).json({ success: true, projects }); } catch (error) { next(error); }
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
