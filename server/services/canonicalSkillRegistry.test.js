import assert from 'node:assert/strict';
import test from 'node:test';
import { getCanonicalSkillById, listCanonicalSkills, resolveCanonicalSkill } from './canonicalSkillRegistry.js';

test('resolves stable IDs, display names, and explicit aliases to canonical records', () => {
  assert.equal(resolveCanonicalSkill('javascript').id, 'javascript');
  assert.equal(resolveCanonicalSkill('  JS  ').name, 'JavaScript');
  assert.equal(resolveCanonicalSkill('Postgres').id, 'postgresql');
  assert.equal(resolveCanonicalSkill('SCIKIT---LEARN').id, 'scikit-learn');
  assert.equal(getCanonicalSkillById('nodejs').name, 'Node.js');
});

test('normalizes case, whitespace, Unicode compatibility forms, and separators', () => {
  assert.equal(resolveCanonicalSkill('  Ｒｅａｃｔ . JS ').id, 'react');
  assert.equal(resolveCanonicalSkill('machine_learning').id, 'machine-learning');
});

test('keeps symbol-significant language names distinct', () => {
  assert.equal(resolveCanonicalSkill('C').id, 'c');
  assert.equal(resolveCanonicalSkill('C++').id, 'cpp');
  assert.equal(resolveCanonicalSkill('C#').id, 'csharp');
  assert.equal(resolveCanonicalSkill('C sharp').id, 'csharp');
  assert.equal(resolveCanonicalSkill('C-sharp').id, 'csharp');
  assert.equal(resolveCanonicalSkill('CS'), null);
});

test('returns null for unknown, empty, and non-string skill values', () => {
  assert.equal(resolveCanonicalSkill('Kubernetes'), null);
  assert.equal(resolveCanonicalSkill('   '), null);
  assert.equal(resolveCanonicalSkill(null), null);
});

test('registry IDs are stable and unique', () => {
  const skills = listCanonicalSkills();
  assert.ok(skills.length > 0);
  assert.equal(new Set(skills.map(({ id }) => id)).size, skills.length);
  assert.ok(skills.every(({ id }) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)));
});
