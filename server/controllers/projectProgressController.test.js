import assert from 'node:assert/strict';
import test from 'node:test';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Milestone from '../models/Milestone.js';
import ProjectRoadmap from '../models/ProjectRoadmap.js';
import { createTask, getProjectProgress } from './projectProgressController.js';

const id = (value) => value.padStart(24, '0');
const response = () => ({ statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });

test('progress lookup scopes the project query to its owner', async () => {
  const originals = { project: Project.findOne, tasks: Task.find, taskExists: Task.exists, milestones: Milestone.find, roadmap: ProjectRoadmap.findOne };
  const projectId = id('1'); const ownerId = id('2'); let query;
  try {
    Project.findOne = async (filter) => { query = filter; return { _id: projectId, owner: ownerId, title: 'Owned', status: 'Planning', phases: [] }; };
    ProjectRoadmap.findOne = () => ({ sort: async () => null });
    Task.exists = async () => false;
    Task.find = () => ({ sort: async () => [] });
    Milestone.find = () => ({ sort: async () => [] });
    const res = response(); let error;
    await getProjectProgress({ params: { projectId }, user: { _id: ownerId, name: 'Owner' } }, res, (value) => { error = value; });
    assert.equal(error, undefined);
    assert.deepEqual(query, { _id: projectId, owner: ownerId });
    assert.equal(res.body.progress.percent, null);
    assert.equal(res.body.roadmap, null);
  } finally { Project.findOne = originals.project; Task.find = originals.tasks; Task.exists = originals.taskExists; Milestone.find = originals.milestones; ProjectRoadmap.findOne = originals.roadmap; }
});

test('progress reports the latest approved roadmap without altering its existing task records', async () => {
  const originals = { project: Project.findOne, tasks: Task.find, taskExists: Task.exists, milestones: Milestone.find, roadmap: ProjectRoadmap.findOne };
  const projectId = id('1'); const ownerId = id('2'); const roadmapId = id('9');
  try {
    Project.findOne = async () => ({ _id: projectId, owner: ownerId, title: 'Owned', status: 'Planning', phases: [] });
    ProjectRoadmap.findOne = () => ({ sort: async () => ({ _id: roadmapId, title: 'Delivery plan', version: 2, updatedAt: new Date('2026-11-05') }) });
    Task.exists = async (filter) => String(filter.roadmapId) === roadmapId;
    Task.find = () => ({ sort: async () => [] }); Milestone.find = () => ({ sort: async () => [] });
    const res = response(); let error;
    await getProjectProgress({ params: { projectId }, user: { _id: ownerId, name: 'Owner' } }, res, (value) => { error = value; });
    assert.equal(error, undefined);
    assert.deepEqual(res.body.roadmap, { _id: roadmapId, title: 'Delivery plan', version: 2, status: undefined, approvedAt: new Date('2026-11-05') });
  } finally { Project.findOne = originals.project; Task.find = originals.tasks; Task.exists = originals.taskExists; Milestone.find = originals.milestones; ProjectRoadmap.findOne = originals.roadmap; }
});

test('progress exposes a draft roadmap without importing it as execution work', async () => {
  const originals = { project: Project.findOne, tasks: Task.find, taskExists: Task.exists, milestones: Milestone.find, roadmap: ProjectRoadmap.findOne };
  const projectId = id('1'); const ownerId = id('2'); const roadmapId = id('8');
  try {
    Project.findOne = async () => ({ _id: projectId, owner: ownerId, title: 'Owned', status: 'Planning', phases: [] });
    ProjectRoadmap.findOne = (filter) => ({ sort: async () => filter.status === 'draft' ? { _id: roadmapId, title: 'Draft delivery plan', version: 1, status: 'draft' } : null });
    Task.exists = async () => { throw new Error('Draft roadmaps must not be materialized.'); };
    Task.find = () => ({ sort: async () => [] }); Milestone.find = () => ({ sort: async () => [] });
    const res = response(); let error;
    await getProjectProgress({ params: { projectId }, user: { _id: ownerId, name: 'Owner' } }, res, (value) => { error = value; });
    assert.equal(error, undefined);
    assert.equal(res.body.roadmap.status, 'draft');
    assert.equal(res.body.tasks.length, 0);
  } finally { Project.findOne = originals.project; Task.find = originals.tasks; Task.exists = originals.taskExists; Milestone.find = originals.milestones; ProjectRoadmap.findOne = originals.roadmap; }
});

test('progress lookup returns not found when the project is not owned by the requester', async () => {
  const original = Project.findOne;
  try {
    Project.findOne = async () => null;
    const res = response(); let error;
    await getProjectProgress({ params: { projectId: id('1') }, user: { _id: id('2') } }, res, (value) => { error = value; });
    assert.equal(error.statusCode, 404);
    assert.equal(error.message, 'Project not found.');
  } finally { Project.findOne = original; }
});

test('task creation validates the owner project and persists only the submitted task', async () => {
  const originals = { project: Project.findOne, tasks: Task.find, create: Task.create };
  const projectId = id('1'); const ownerId = id('2'); const phaseId = id('3'); let query; let created;
  try {
    Project.findOne = async (filter) => { query = filter; return { _id: projectId, owner: ownerId, phases: [{ _id: phaseId }] }; };
    Task.find = async () => [];
    Task.create = async (document) => { created = document; return { toObject: () => ({ ...document, dueDate: document.dueDate }) }; };
    const res = response(); let error;
    await createTask({ params: { projectId }, user: { _id: ownerId }, body: { title: 'Write tests', phase: phaseId, status: 'Todo', dependencies: [] } }, res, (value) => { error = value; });
    assert.equal(error, undefined);
    assert.deepEqual(query, { _id: projectId, owner: ownerId });
    assert.equal(String(created.project), projectId);
    assert.equal(created.title, 'Write tests');
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.task.dueDate, null);
  } finally { Project.findOne = originals.project; Task.find = originals.tasks; Task.create = originals.create; }
});
