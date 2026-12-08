import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRuntimeConfiguration } from './runtimeConfig.js';

const valid = () => ({
  MONGODB_URI: 'mongodb://localhost:27017/mentorx_staging', JWT_SECRET: 'test-secret',
  GEMINI_API_KEY: 'test-key', JUDGE0_URL: 'https://judge.example'
});

test('staging configuration validates required services without returning secrets', () => {
  const result = validateRuntimeConfiguration(valid());
  assert.equal(result.mongoConfigured, true);
  assert.equal(result.geminiKeyCount, 1);
  assert.equal(Object.hasOwn(result, 'JWT_SECRET'), false);
});

test('staging configuration fails before startup for missing providers, invalid URLs, and invalid numeric controls', () => {
  assert.throws(() => validateRuntimeConfiguration({ ...valid(), GEMINI_API_KEY: '' }), /GEMINI_API_KEY/);
  assert.throws(() => validateRuntimeConfiguration({ ...valid(), JUDGE0_URL: 'file:///tmp/judge' }), /JUDGE0_URL/);
  assert.throws(() => validateRuntimeConfiguration({ ...valid(), GEMINI_MAX_ATTEMPTS: '4abc' }), /GEMINI_MAX_ATTEMPTS/);
});
