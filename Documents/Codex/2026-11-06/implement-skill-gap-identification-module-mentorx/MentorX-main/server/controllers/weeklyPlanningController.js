import mongoose from 'mongoose';

import Project from '../models/Project.js';
import ProjectRoadmap from '../models/ProjectRoadmap.js';
import Task from '../models/Task.js';
import WeeklyPlan from '../models/WeeklyPlan.js';

import AppError from '../utils/AppError.js';
import { generateGeminiText } from '../services/geminiClient.js';

const ownedProject = async (projectId, userId) => {
  if (!mongoose.isValidObjectId(projectId)) {
    throw new AppError('Project not found.', 404);
  }

  const project = await Project.findOne({
    _id: projectId,
    owner: userId
  });

  if (!project) {
    throw new AppError('Project not found.', 404);
  }

  return project;
};

const dateOnly = (date) =>
  new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate()
    )
  );

const weekBounds = (value) => {
  const date = value
    ? new Date(`${value}T00:00:00.000Z`)
    : dateOnly(new Date());

  if (Number.isNaN(date.getTime())) {
    throw new AppError('Invalid week date.', 400);
  }

  const start = dateOnly(date);

  start.setUTCDate(
    start.getUTCDate() -
    ((start.getUTCDay() + 6) % 7)
  );

  const end = new Date(start);

  end.setUTCDate(end.getUTCDate() + 6);

  return { start, end };
};

const serialize = (plan) => ({
  ...plan.toObject(),

  scheduledTasks: plan.scheduledTasks.map((item) => ({
    ...item.toObject(),

    scheduledStartDate:
      item.scheduledStartDate.toISOString().slice(0, 10),

    scheduledEndDate:
      item.scheduledEndDate.toISOString().slice(0, 10),

    task: item.taskId
  }))
});

const loadSource = async (project, userId) => {
  const roadmap = await ProjectRoadmap.findOne({
    userId,
    projectId: project._id,
    status: 'approved'
  }).sort({ version: -1 });

  if (!roadmap) {
    const draft = await ProjectRoadmap.findOne({
      userId,
      projectId: project._id,
      status: 'draft'
    }).sort({ version: -1 });

    throw new AppError(
      draft
        ? 'Your latest roadmap is still a draft. Review and approve it before creating a weekly plan.'
        : 'An approved project roadmap is required before weekly planning.',
      409
    );
  }

  const tasks = await Task.find({
    project: project._id,
    roadmapId: roadmap._id
  }).sort({
    dueDate: 1,
    createdAt: 1
  });

  if (!tasks.length) {
    throw new AppError(
      'The approved roadmap has no tracked tasks to schedule.',
      409
    );
  }

  return { roadmap, tasks };
};

// GET WEEKLY PLAN

export const getWeeklyPlan = async (req, res, next) => {
  try {
    const project = await ownedProject(
      req.params.projectId,
      req.user._id
    );

    const { roadmap } = await loadSource(
      project,
      req.user._id
    );

    const { start, end } = weekBounds(req.query.week);

    const plan = await WeeklyPlan.findOne({
      userId: req.user._id,
      projectId: project._id,
      roadmapId: roadmap._id,
      weekStartDate: start
    }).populate('scheduledTasks.taskId');

    const tasks = await Task.find({
      project: project._id,
      roadmapId: roadmap._id
    }).populate('assignee', 'name');

    res.json({
      success: true,

      roadmap: {
        _id: roadmap._id,
        version: roadmap.version,
        title: roadmap.title
      },

      week: {
        start: start.toISOString().slice(0, 10),
        end: end.toISOString().slice(0, 10)
      },

      plan: plan ? serialize(plan) : null,
      tasks
    });

  } catch (error) {
    next(error);
  }
};

// GENERATE WEEKLY PLAN USING GEMINI AI

export const generateWeeklyPlan = async (req, res, next) => {
  try {
    const project = await ownedProject(
      req.body.projectId,
      req.user._id
    );

    const { roadmap, tasks } = await loadSource(
      project,
      req.user._id
    );

    const { start, end } = weekBounds(req.body.week);

    let plan = await WeeklyPlan.findOne({
      userId: req.user._id,
      projectId: project._id,
      roadmapId: roadmap._id,
      weekStartDate: start
    });

    if (plan?.status === 'APPROVED') {
      throw new AppError(
        'This week already has an approved plan. Create a revision instead of overwriting it.',
        409
      );
    }

    const available = tasks.filter(
      (task) => task.status !== 'Completed'
    );

    if (!available.length) {
      throw new AppError(
        'All roadmap tasks are already completed. There is no remaining work to schedule.',
        409
      );
    }

    const prompt = `
Create a realistic weekly execution plan for Monday
${start.toISOString().slice(0, 10)} through Sunday
${end.toISOString().slice(0, 10)}.

Use ONLY the supplied roadmap tasks.

Prioritize dependencies, due dates, priority,
blocked state and remaining work.

Do not invent team members, skills, availability or tasks.

This app currently supports only its project owner
as an assignee, so do not assign other people.

Return JSON only with:

weeklyObjective (string)
weeklyGoals (string array)
deliverables (string array)
recommendations (string array)

scheduledTasks (array of objects containing):
taskId matching supplied IDs exactly
scheduledStartDate YYYY-MM-DD
scheduledEndDate YYYY-MM-DD
plannedHours number

Schedule each selected task within this week.
Use 0 plannedHours if estimate is unknown.
Avoid tasks whose dependencies are not completed.

Data:

${JSON.stringify({
  project: {
    title: project.title,
    description: project.description
  },

  roadmapVersion: roadmap.version,

  tasks: available.map((task) => ({
    id: String(task._id),
    title: task.title,
    description: task.description,
    status: task.status,
    dueDate: task.dueDate,
    dependencies: task.dependencies.map(String),

    priority:
      roadmap.roadmap.phases
        .flatMap((phase) => phase.tasks || [])
        .find(
          (item) => item.taskId === task.roadmapTaskId
        )?.priority || 'Medium',

    phase: project.phases.find(
      (phase) =>
        String(phase._id) === String(task.phase)
    )?.name
  }))
})}
`;

    const raw = await generateGeminiText(prompt, {
      responseMimeType: 'application/json',
      temperature: 0.25,
      maxOutputTokens: 5000
    });

    let generated;

    try {
      generated = JSON.parse(
        String(raw)
          .replace(/^```json\s*/i, '')
          .replace(/```\s*$/, '')
          .trim()
      );
    } catch {
      throw new AppError(
        'AI returned an invalid weekly plan. Please retry.',
        502
      );
    }

    const taskMap = new Map(
      available.map((task) => [
        String(task._id),
        task
      ])
    );

    const scheduledTasks = (
      Array.isArray(generated.scheduledTasks)
        ? generated.scheduledTasks
        : []
    )
      .slice(0, 40)
      .map((item) => {
        const task = taskMap.get(String(item.taskId));

        if (!task) return null;

        const from = new Date(
          `${item.scheduledStartDate}T00:00:00.000Z`
        );

        const to = new Date(
          `${item.scheduledEndDate}T00:00:00.000Z`
        );

        if (
          Number.isNaN(from.getTime()) ||
          Number.isNaN(to.getTime()) ||
          from < start ||
          to > end ||
          to < from
        ) {
          return null;
        }

        const hours = Number(item.plannedHours);

        return {
          taskId: task._id,
          scheduledStartDate: from,
          scheduledEndDate: to,

          plannedHours: Number.isFinite(hours)
            ? Math.max(0, Math.min(168, hours))
            : 0
        };
      })
      .filter(Boolean);

    if (!scheduledTasks.length) {
      throw new AppError(
        'AI could not create a valid schedule from the available roadmap tasks. Please retry.',
        502
      );
    }

    const update = {
      weeklyObjective:
        String(generated.weeklyObjective || '').slice(0, 1000),

      weeklyGoals:
        Array.isArray(generated.weeklyGoals)
          ? generated.weeklyGoals.slice(0, 10).map(String)
          : [],

      deliverables:
        Array.isArray(generated.deliverables)
          ? generated.deliverables.slice(0, 10).map(String)
          : [],

      aiRecommendations:
        Array.isArray(generated.recommendations)
          ? generated.recommendations.slice(0, 10).map(String)
          : [],

      scheduledTasks,
      status: 'DRAFT',
      roadmapVersion: roadmap.version,
      weekEndDate: end
    };

    if (plan) {
      Object.assign(plan, update);
    } else {
      plan = new WeeklyPlan({
        userId: req.user._id,
        projectId: project._id,
        roadmapId: roadmap._id,
        weekStartDate: start,
        ...update
      });
    }

    await plan.save();

    res.status(201).json({
      success: true,
      message: 'AI weekly plan generated. Review it before approval.',
      plan: serialize(plan)
    });

  } catch (error) {
    next(error);
  }
};

// UPDATE SCHEDULED TASK

export const updateScheduledTask = async (req, res, next) => {
  try {
    const plan = await WeeklyPlan.findOne({
      _id: req.params.planId,
      userId: req.user._id
    });

    if (!plan) {
      throw new AppError('Weekly plan not found.', 404);
    }

    if (plan.status !== 'DRAFT') {
      throw new AppError(
        'Only draft plans can be edited.',
        409
      );
    }

    const item = plan.scheduledTasks.id(
      req.params.scheduledTaskId
    );

    if (!item) {
      throw new AppError(
        'Scheduled task not found.',
        404
      );
    }

    const from = new Date(
      `${req.body.scheduledStartDate}T00:00:00.000Z`
    );

    const to = new Date(
      `${req.body.scheduledEndDate}T00:00:00.000Z`
    );

    if (
      Number.isNaN(from.getTime()) ||
      Number.isNaN(to.getTime()) ||
      from < plan.weekStartDate ||
      to > plan.weekEndDate ||
      to < from
    ) {
      throw new AppError(
        'Choose valid dates within this Monday–Sunday week.',
        400
      );
    }

    const hours = Number(req.body.plannedHours);

    if (
      !Number.isFinite(hours) ||
      hours < 0 ||
      hours > 168
    ) {
      throw new AppError(
        'Planned hours must be between 0 and 168.',
        400
      );
    }

    item.scheduledStartDate = from;
    item.scheduledEndDate = to;
    item.plannedHours = hours;

    await plan.save();

    res.json({
      success: true,
      plan: serialize(plan)
    });

  } catch (error) {
    next(error);
  }
};

// APPROVE WEEKLY PLAN

export const approveWeeklyPlan = async (req, res, next) => {
  try {
    const plan = await WeeklyPlan.findOne({
      _id: req.params.planId,
      userId: req.user._id
    });

    if (!plan) {
      throw new AppError(
        'Weekly plan not found.',
        404
      );
    }

    const roadmap = await ProjectRoadmap.findOne({
      _id: plan.roadmapId,
      userId: req.user._id,
      status: 'approved'
    });

    if (
      !roadmap ||
      roadmap.version !== plan.roadmapVersion
    ) {
      throw new AppError(
        'The approved roadmap has changed. Generate and review a new weekly plan.',
        409
      );
    }

    if (!plan.scheduledTasks.length) {
      throw new AppError(
        'Add at least one scheduled task before approval.',
        400
      );
    }

    plan.status = 'APPROVED';

    await plan.save();

    res.json({
      success: true,
      message: 'Weekly plan approved.',
      plan: serialize(plan)
    });

  } catch (error) {
    next(error);
  }
};