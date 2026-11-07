import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSkillGap } from './skillGapScoring.js';

const member = (skills = [], experience = 'Intermediate') => ({ _id: 'owner-1', name: 'Project Owner', skills, experience });
const skill = (name, overrides = {}) => ({ name, category: 'Technical', requiredLevel: 'Intermediate', importance: 'Medium', ...overrides });

test('skills listed in a profile remain partial until evidence is verified', () => {
  const result = calculateSkillGap({ requiredSkills: [skill('Python'), skill('React')], member: member(['python', 'React']), tasks: [] });
  assert.equal(result.requiredSkills.length, 2);
  assert.equal(result.availableSkills.length, 0);
  assert.equal(result.partialSkills.length, 2);
  assert.equal(result.overallSkillCoverage, 35);
  assert.equal(result.requiredSkills[0].members[0].verified, false);
});

test('insufficient proficiency and active assignments reduce confidence-adjusted capacity', () => {
  const result = calculateSkillGap({ requiredSkills: [skill('Python', { requiredLevel: 'Advanced' })], member: member(['Python'], 'Beginner'), tasks: [{ assignee: 'owner-1', status: 'Todo' }, { assignee: 'owner-1', status: 'In Progress' }] });
  assert.equal(result.requiredSkills[0].status, 'Partially Available');
  assert.equal(result.memberSkillMapping[0].assignedTaskCount, 2);
  assert.equal(result.requiredSkills[0].memberAvailability, 80);
});

test('missing critical skills become critical gaps and are included in missing list', () => {
  const result = calculateSkillGap({ requiredSkills: [skill('Model Evaluation', { importance: 'Critical' })], member: member([]), tasks: [] });
  assert.equal(result.missingSkills.length, 1);
  assert.equal(result.criticalGaps.length, 1);
  assert.equal(result.requiredSkills[0].severity, 'Critical');
  assert.equal(result.overallSkillCoverage, 0);
});

test('completed tasks do not reduce member availability and empty profiles fail closed', () => {
  const result = calculateSkillGap({ requiredSkills: [skill('Node.js')], member: member([], 'Beginner'), tasks: [{ assignee: 'owner-1', status: 'Completed' }] });
  assert.equal(result.requiredSkills[0].status, 'Missing');
  assert.equal(result.requiredSkills[0].memberAvailability, 100);
  assert.equal(result.memberSkillMapping[0].selfReportedSkills.length, 0);
});

test('duplicate skill names are compared case and punctuation insensitively', () => {
  const result = calculateSkillGap({ requiredSkills: [skill('React.js')], member: member(['react js']), tasks: [] });
  assert.equal(result.partialSkills.length, 1);
  assert.equal(result.missingSkills.length, 0);
});
