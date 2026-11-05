import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRoadmapResponse } from './roadmapService.js';

const task = { taskId: 'T01', title: 'Define requirements', description: 'Document the supported user flows.', priority: 'High', estimatedDuration: 2, startDate: '2026-11-05', dueDate: '2026-11-06', assignedRole: 'Analyst', dependencies: [], dependencyExplanation: '', requiredSkills: ['Analysis'], technologies: [], expectedOutput: 'Requirements document', completionCriteria: ['Reviewed'], subtasks: [] };
const response = (tasks) => ({ projectOverview: { title: 'MentorX', objective: 'Plan work', summary: 'A roadmap.', totalDuration: 10, complexity: 'Intermediate', developmentApproach: 'Agile' }, phases: [{ phaseId: 'PH01', name: 'Planning', description: 'Establish scope.', objective: 'Agree scope.', estimatedStartDate: '2026-11-05', estimatedEndDate: '2026-11-06', estimatedDuration: 2, requiredSkills: ['Analysis'], expectedOutput: 'Scope', milestones: [{ milestoneId: 'M01', name: 'Scope agreed', description: 'Scope approved.', targetDate: '2026-11-06', targetWeek: 'Week 1', relatedTasks: ['T01'], expectedDeliverables: ['Scope'], completionCriteria: ['Approval'] }], tasks }], weeklyTimeline: [], teamDistribution: [], mvpFeatures: [], futureEnhancements: [], risks: [], finalRecommendations: [] });

test('accepts the direct phase.tasks structure required by the roadmap frontend', () => {
  const validated = validateRoadmapResponse(response([task]));
  assert.equal(validated.phases[0].tasks[0].taskId, 'T01');
});

test('strictly rejects phases whose tasks are nested under milestones instead of phase.tasks', () => {
  const malformed = response([]);
  malformed.phases[0].milestones[0].tasks = [task];
  assert.throws(() => validateRoadmapResponse(malformed), /Every generated phase must contain a task/);
});
