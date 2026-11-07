import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Milestone from '../models/Milestone.js';
import { materializeApprovedRoadmap } from './roadmapApprovalService.js';

const phase = { phaseId: 'PH01', name: 'Planning', description: 'Define scope.', tasks: [{ taskId: 'T01', title: 'Gather requirements', description: 'Document flows.', dueDate: '2026-11-08', dependencies: [] }, { taskId: 'T02', title: 'Approve scope', description: 'Review scope.', dueDate: '2026-11-10', dependencies: ['T01'] }], milestones: [{ milestoneId: 'M01', name: 'Scope approved', description: 'Scope reviewed.', targetDate: '2026-11-10', relatedTasks: ['T01', 'T02'] }] };

test('materializes an approved roadmap once and preserves task execution state on repeated approval', async () => {
  const originals = { taskFind: Task.find, taskCreate: Task.create, milestoneFind: Milestone.find, milestoneCreate: Milestone.create };
  const tasks = []; const milestones = [];
  try {
    Task.find = async () => [...tasks];
    Task.create = async (document) => { const item = { ...document, _id: new mongoose.Types.ObjectId(), save: async () => item }; tasks.push(item); return item; };
    Milestone.find = async () => [...milestones];
    Milestone.create = async (document) => { const item = { ...document, _id: new mongoose.Types.ObjectId(), save: async () => item }; milestones.push(item); return item; };
    const project = new Project({ owner: new mongoose.Types.ObjectId(), title: 'MentorX', description: 'A sufficiently detailed project description.', phases: [] });
    project.save = async () => project;
    const roadmap = { _id: new mongoose.Types.ObjectId(), roadmap: { phases: [phase] } };

    const first = await materializeApprovedRoadmap({ project, roadmap });
    assert.deepEqual(first, { phasesCreated: 1, milestonesCreated: 1, tasksCreated: 2, tasksLinked: 0 });
    assert.equal(tasks[0].status, 'Todo');
    assert.deepEqual(tasks[1].dependencies.map(String), [String(tasks[0]._id)]);

    tasks[0].status = 'Completed';
    const second = await materializeApprovedRoadmap({ project, roadmap });
    assert.equal(second.tasksCreated, 0);
    assert.equal(milestones.length, 1);
    assert.equal(tasks.length, 2);
    assert.equal(tasks[0].status, 'Completed');
    assert.equal(tasks[0].dueDate.toISOString().slice(0, 10), '2026-11-08');
  } finally {
    Task.find = originals.taskFind; Task.create = originals.taskCreate;
    Milestone.find = originals.milestoneFind; Milestone.create = originals.milestoneCreate;
  }
});
