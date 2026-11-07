import mongoose from 'mongoose';

import Project from '../models/Project.js';
import ProjectRoadmap from '../models/ProjectRoadmap.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import SkillGapAnalysis from '../models/SkillGapAnalysis.js';
import ProjectRole from '../models/ProjectRole.js';
import RoleRecommendation from '../models/RoleRecommendation.js';
import RoleAssignment from '../models/RoleAssignment.js';

import AppError from '../utils/AppError.js';

import {
  generateProjectRoles,
  calculateRoleFit,
  explainRoleRecommendations
} from '../services/roleRecommendationService.js';

const projectForOwner = async (projectId, ownerId) => {
  if (!mongoose.isValidObjectId(projectId)) {
    throw new AppError('Project not found.', 404);
  }

  const project = await Project.findOne({
    _id: projectId,
    owner: ownerId
  });

  if (!project) {
    throw new AppError('Project not found.', 404);
  }

  return project;
};

const collectProjectData = async (project) => {
  const [tasks, roadmap] = await Promise.all([
    Task.find({ project: project._id })
      .sort({ dueDate: 1, createdAt: 1 }),

    ProjectRoadmap.findOne({
      projectId: project._id,
      userId: project.owner,
      status: 'approved'
    }).sort({ version: -1 })
  ]);

  const phases = Array.isArray(roadmap?.roadmap?.phases)
    ? roadmap.roadmap.phases
    : (project.phases || []);

  const assigneeIds = tasks
    .map(task => task.assignee)
    .filter(Boolean)
    .map(String);

  const memberIds = [
    ...new Set([
      String(project.owner),
      ...assigneeIds
    ])
  ];

  const members = await User.find({
    _id: { $in: memberIds }
  })
    .select(
      'name email branch skills interests experience githubUsername linkedinUrl trustScore isVerified'
    )
    .sort({ name: 1 });

  return {
    tasks,
    phases,
    roadmap,
    members
  };
};

const toMember = (user, project) => ({
  _id: user._id,
  name: user.name,
  branch: user.branch,
  skills: user.skills || [],
  interests: user.interests || [],
  experience: user.experience,
  githubUsername: user.githubUsername,
  linkedinUrl: user.linkedinUrl,
  profileEvidence:
    'Self-reported profile fields; no skill verification is stored per skill.',
  source:
    String(user._id) === String(project.owner)
      ? 'Project owner'
      : 'Assigned to project task'
});

export const getRoleWorkspace = async (req, res, next) => {
  try {
    const project = await projectForOwner(
      req.params.projectId,
      req.user._id
    );

    const [
      { tasks, phases, roadmap, members },
      roles,
      recommendations,
      assignments,
      skillGap
    ] = await Promise.all([
      collectProjectData(project),

      ProjectRole.find({
        projectId: project._id,
        status: 'active'
      }).sort({
        importance: 1,
        roleName: 1
      }),

      RoleRecommendation.find({
        projectId: project._id
      })
        .populate('memberId', 'name branch skills experience')
        .populate('roleId', 'roleName importance')
        .sort({ suitabilityScore: -1 }),

      RoleAssignment.find({
        projectId: project._id,
        assignmentStatus: 'active'
      })
        .populate('memberId', 'name')
        .populate('roleId', 'roleName'),

      SkillGapAnalysis.findOne({
        projectId: project._id,
        userId: req.user._id
      }).sort({ analysisVersion: -1 })
    ]);

    res.json({
      success: true,
      project,

      members: members.map(user =>
        toMember(user, project)
      ),

      phases,

      tasks: tasks.map(task => ({
        _id: task._id,
        title: task.title,
        status: task.status,
        assignee: task.assignee
      })),

      roles,
      recommendations,
      assignments,

      skillGap: skillGap
        ? {
            missingSkills: skillGap.missingSkills || [],
            criticalGaps: skillGap.criticalGaps || [],
            overallSkillCoverage:
              skillGap.overallSkillCoverage
          }
        : null,

      memberSource:
        'Project owner and users assigned to existing project tasks. This project does not currently have a separate team membership model.'
    });
  } catch (error) {
    next(error);
  }
};

export const generateRoles = async (req, res, next) => {
  try {
    const project = await projectForOwner(
      req.params.projectId,
      req.user._id
    );

    const { tasks, phases } =
      await collectProjectData(project);

    const generated = await generateProjectRoles({
      project,
      phases,
      tasks
    });

    const existingAssignments = await RoleAssignment.find({
      projectId: project._id,
      assignmentStatus: 'active'
    });

    const existingRoleIds = new Set(
      existingAssignments.map(item =>
        String(item.roleId)
      )
    );

    const saved = [];

    for (const role of generated) {
      const doc = await ProjectRole.findOneAndUpdate(
        {
          projectId: project._id,
          roleName: role.roleName
        },
        {
          $set: {
            ...role,
            ownerId: req.user._id
          }
        },
        {
          new: true,
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true
        }
      );

      saved.push(doc);
    }

    // Archive roles no longer suggested only when
    // they have no active assignment.
    const keep = saved.map(item => item._id);

    await ProjectRole.updateMany(
      {
        projectId: project._id,
        _id: {
          $nin: [
            ...keep,
            ...[...existingRoleIds].map(
              id => new mongoose.Types.ObjectId(id)
            )
          ]
        }
      },
      {
        $set: { status: 'archived' }
      }
    );

    res.status(201).json({
      success: true,
      roles: saved,
      preservedAssignmentCount: existingRoleIds.size
    });
  } catch (error) {
    next(error);
  }
};

export const analyzeRoles = async (req, res, next) => {
  try {
    const project = await projectForOwner(
      req.params.projectId,
      req.user._id
    );

    const [
      { members },
      roles
    ] = await Promise.all([
      collectProjectData(project),

      ProjectRole.find({
        projectId: project._id,
        status: 'active'
      })
    ]);

    if (!roles.length) {
      throw new AppError(
        'Generate and review project roles before analyzing members.',
        400
      );
    }

    if (!members.length) {
      throw new AppError(
        'No project contributors were found.',
        400
      );
    }

    const draft = [];

    for (const role of roles) {
      for (const member of members) {
        const fit = calculateRoleFit({
          member,
          role,
          project
        });

        draft.push({
          projectId: project._id,
          roleId: role._id,
          memberId: member._id,
          ...fit,
          recommendationStatus: 'suggested'
        });
      }
    }

    const explanations =
      await explainRoleRecommendations({
        project,

        recommendations: draft.map(item => {
          const member = members.find(
            person =>
              String(person._id) === String(item.memberId)
          );

          const role = roles.find(
            person =>
              String(person._id) === String(item.roleId)
          );

          return {
            ...item,
            memberName: member?.name,
            experience: member?.experience,
            skills: member?.skills,
            interests: member?.interests,
            roleName: role?.roleName,
            requiredSkills: role?.requiredSkills
          };
        })
      });

    const saved = [];

    for (const item of draft) {
      const ai = explanations.find(
        row =>
          String(row.memberId) === String(item.memberId) &&
          String(row.roleId) === String(item.roleId)
      );

      const {
        recommendationStatus,
        ...calculatedFields
      } = item;

      const doc = await RoleRecommendation.findOneAndUpdate(
        {
          projectId: project._id,
          roleId: item.roleId,
          memberId: item.memberId
        },
        {
          $set: {
            ...calculatedFields,

            strengths: Array.isArray(ai?.strengths)
              ? ai.strengths.slice(0, 5)
              : item.matchingSkills.map(
                  skill => `Profile lists ${skill}.`
                ),

            improvementSuggestions:
              Array.isArray(ai?.improvementSuggestions)
                ? ai.improvementSuggestions.slice(0, 5)
                : item.missingSkills
                    .slice(0, 5)
                    .map(
                      skill =>
                        `Build practical experience in ${skill}.`
                    ),

            explanation:
              typeof ai?.explanation === 'string'
                ? ai.explanation.slice(0, 1000)
                : 'This score is calculated from the profile fields currently available. AI explanation was unavailable.'
          },

          $setOnInsert: {
            recommendationStatus: 'suggested'
          }
        },
        {
          new: true,
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true
        }
      );

      saved.push(doc);
    }

    res.status(201).json({
      success: true,
      recommendations: saved,
      message:
        'Suitability scores calculated from available profile information.'
    });
  } catch (error) {
    next(error);
  }
};

export const assignRole = async (req, res, next) => {
  try {
    const project = await projectForOwner(
      req.params.projectId,
      req.user._id
    );

    const {
      roleId,
      memberId,
      assignmentType = 'primary'
    } = req.body;

    if (
      !mongoose.isValidObjectId(roleId) ||
      !mongoose.isValidObjectId(memberId)
    ) {
      throw new AppError(
        'Select a valid role and member.',
        400
      );
    }

    if (!['primary', 'secondary'].includes(assignmentType)) {
      throw new AppError(
        'Invalid assignment type.',
        400
      );
    }

    const role = await ProjectRole.findOne({
      _id: roleId,
      projectId: project._id,
      status: 'active'
    });

    if (!role) {
      throw new AppError(
        'The selected role does not belong to this project.',
        404
      );
    }

    const { members } =
      await collectProjectData(project);

    if (
      !members.some(
        member => String(member._id) === String(memberId)
      )
    ) {
      throw new AppError(
        'This member is not a project contributor. Assign them to a project task first.',
        403
      );
    }

    const [
      recommendation,
      existing
    ] = await Promise.all([
      RoleRecommendation.findOne({
        projectId: project._id,
        roleId,
        memberId
      }),

      RoleAssignment.findOne({
        projectId: project._id,
        memberId,
        assignmentStatus: 'active',
        assignmentType: 'primary'
      })
    ]);

    if (!recommendation) {
      throw new AppError(
        'Generate recommendations for this member and role before assigning.',
        400
      );
    }

    if (
      assignmentType === 'primary' &&
      existing &&
      String(existing.roleId) !== String(roleId)
    ) {
      throw new AppError(
        'This member already has a primary role. Remove or change that assignment first.',
        409
      );
    }

    const assignment = await RoleAssignment.findOneAndUpdate(
      {
        projectId: project._id,
        roleId,
        memberId
      },
      {
        $set: {
          assignmentType,
          assignedBy: req.user._id,
          assignmentStatus: 'active',
          assignedAt: new Date()
        }
      },
      {
        new: true,
        upsert: true,
        runValidators: true
      }
    );

    recommendation.recommendationStatus = 'accepted';
    await recommendation.save();

    res.status(201).json({
      success: true,
      assignment
    });
  } catch (error) {
    next(error);
  }
};

export const removeRoleAssignment = async (
  req,
  res,
  next
) => {
  try {
    const assignment = await RoleAssignment.findById(
      req.params.assignmentId
    );

    if (!assignment) {
      throw new AppError(
        'Role assignment not found.',
        404
      );
    }

    await projectForOwner(
      assignment.projectId,
      req.user._id
    );

    assignment.assignmentStatus = 'removed';
    await assignment.save();

    res.json({
      success: true,
      message: 'Role assignment removed.'
    });
  } catch (error) {
    next(error);
  }
};

export const updateRecommendationStatus = async (
  req,
  res,
  next
) => {
  try {
    const recommendation =
      await RoleRecommendation.findById(
        req.params.recommendationId
      );

    if (!recommendation) {
      throw new AppError(
        'Recommendation not found.',
        404
      );
    }

    await projectForOwner(
      recommendation.projectId,
      req.user._id
    );

    if (
      !['rejected', 'suggested'].includes(req.body.status)
    ) {
      throw new AppError(
        'Use the assignment action to accept a recommendation.',
        400
      );
    }

    recommendation.recommendationStatus = req.body.status;
    await recommendation.save();

    res.json({
      success: true,
      recommendation
    });
  } catch (error) {
    next(error);
  }
};