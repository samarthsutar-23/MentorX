import assert from 'node:assert/strict';
import test from 'node:test';
import { getApiErrorMessage } from './apiErrors.js';

test('prefers a safe message returned by the API', () => {
  assert.equal(getApiErrorMessage({ response: { data: { message: 'Invalid email or password.' } } }), 'Invalid email or password.');
});

test('explains API connection failures without exposing transport details', () => {
  const message = getApiErrorMessage({ code: 'ERR_NETWORK', message: 'Request to http://localhost:5000 failed' });
  assert.match(message, /backend is running/i);
  assert.doesNotMatch(message, /localhost:5000/);
});
