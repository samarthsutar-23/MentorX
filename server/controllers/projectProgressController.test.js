import assert from 'node:assert/strict';
import test from 'node:test';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Milestone from '../models/Milestone.js';
import { createTask, getProjectProgress } from './projectProgressController.js';

const id = (value) => value.padStart(24, '0');
const response = () => ({ statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });

test('progress lookup scopes the project query to its owner', async () => {
  const originals = { project: Project.findOne, tasks: Task.find, milestones: Milestone.find };
  const projectId = id('1'); const ownerId = id('2'); let query;
  try {
    Project.findOne = async (filter) => { query = filter; return { _id: projectId, owner: ownerId, title: 'Owned', status: 'Planning', phases: [] }; };
    Task.find = () => ({ sort: async () => [] });
    Milestone.find = () => ({ sort: async () => [] });
    const res = response(); let error;
    await getProjectProgress({ params: { projectId }, user: { _id: ownerId, name: 'Owner' } }, res, (value) => { error = value; });
    assert.equal(error, undefined);
    assert.deepEqual(query, { _id: projectId, owner: ownerId });
    assert.equal(res.body.progress.percent, null);
  } finally { Project.findOne = originals.project; Task.find = originals.tasks; Milestone.find = originals.milestones; }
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
