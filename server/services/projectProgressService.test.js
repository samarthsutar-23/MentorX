import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateProjectProgress, parseDateOnly, percentFor, validateDependencyGraph, validatePhaseUpdate } from './projectProgressService.js';

const oid = (value) => value.padStart(24, '0');

test('parses strict UTC calendar dates and rejects invalid dates', () => {
  assert.equal(parseDateOnly('2026-11-05').toISOString(), '2026-11-05T00:00:00.000Z');
  assert.equal(parseDateOnly(null), null);
  assert.throws(() => parseDateOnly('2026-02-30'), /valid calendar date/i);
  assert.throws(() => parseDateOnly('2026-2-03'), /YYYY-MM-DD/i);
});

test('returns null for empty progress and rounds equal-weight completed tasks', () => {
  assert.equal(percentFor([]), null);
  assert.equal(percentFor([{ status: 'Completed' }, { status: 'Todo' }, { status: 'Todo' }]), 33);
});

test('validates the complete proposed dependency graph and rejects self, external, and cyclic dependencies', () => {
  const tasks = [{ _id: oid('1'), dependencies: [oid('2')] }, { _id: oid('2'), dependencies: [] }];
  assert.throws(() => validateDependencyGraph(tasks, oid('1'), [oid('1')]), /itself/i);
  assert.throws(() => validateDependencyGraph(tasks, oid('1'), [oid('3')]), /same project/i);
  assert.throws(() => validateDependencyGraph(tasks, oid('2'), [oid('1')]), /cycle/i);
  assert.doesNotThrow(() => validateDependencyGraph(tasks, oid('1'), []));
});

test('preserves phase IDs, creates IDs for new phases, and blocks removal of referenced phases', () => {
  const existing = [{ _id: oid('1'), name: 'Plan', description: '', order: 0 }, { _id: oid('2'), name: 'Build', description: '', order: 1 }];
  const project = { phases: existing };
  const updated = validatePhaseUpdate(project, [{ _id: oid('1'), name: 'Planning', order: 0 }, { _id: oid('2'), name: 'Build', order: 1 }, { name: 'Review', order: 2 }], [], [], []);
  assert.equal(String(updated[0]._id), oid('1'));
  assert.notEqual(String(updated[2]._id), oid('1'));
  assert.throws(() => validatePhaseUpdate(project, [{ _id: oid('1'), name: 'Plan', order: 0 }], [oid('2')], [{ phase: oid('2') }], []), /referenced/i);
  assert.throws(() => validatePhaseUpdate(project, [{ name: 'Plan', order: 0 }], [], [], []), /require their IDs/i);
  assert.doesNotThrow(() => validatePhaseUpdate(project, [{ _id: oid('1'), name: 'Plan', order: 0 }], [oid('2')], [], []));
});

test('aggregates progress, workload, dependencies, and overdue state from saved tasks only', () => {
  const oldNow = Date.now;
  Date.now = () => Date.UTC(2026, 10, 5, 18);
  try {
    const owner = { _id: oid('9'), name: 'Owner' };
    const phase = oid('8');
    const tasks = [
      { _id: oid('1'), title: 'Done', phase, milestone: null, status: 'Completed', dueDate: new Date(Date.UTC(2026, 10, 1)), assignee: owner._id, dependencies: [] },
      { _id: oid('2'), title: 'Late', phase, milestone: null, status: 'Todo', dueDate: new Date(Date.UTC(2026, 10, 4)), assignee: null, dependencies: [] },
      { _id: oid('3'), title: 'Waiting', phase, milestone: null, status: 'In Progress', dueDate: new Date(Date.UTC(2026, 10, 5)), assignee: owner._id, dependencies: [oid('2')] }
    ];
    const result = calculateProjectProgress({ project: { _id: oid('7'), title: 'P', status: 'In Progress', phases: [{ _id: phase, name: 'Build', order: 0 }] }, tasks, milestones: [], owner });
    assert.equal(result.progress.percent, 33);
    assert.equal(result.progress.overdueTasks, 1);
    assert.equal(result.progress.blockedTasks, 0);
    assert.equal(result.progress.waitingOnDependencies, 1);
    assert.equal(result.phases[0].percent, 33);
    assert.equal(result.workload.owner.assignedTasks, 2);
    assert.equal(result.workload.unassignedTasks, 1);
    assert.equal(result.tasks[0].overdue, false);
    assert.equal(result.tasks[2].dueDate, '2026-11-05');
  } finally { Date.now = oldNow; }
});
