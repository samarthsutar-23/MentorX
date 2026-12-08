import assert from 'node:assert/strict';
import test from 'node:test';
import { getGeminiApiKeys, getGeminiModels, isModelAvailabilityError, isTransientGeminiError } from './geminiClient.js';

test('loads configured Gemini keys in priority order without duplicates', () => {
  const keys = getGeminiApiKeys({ GEMINI_API_KEY: 'primary', GEMINI_API_KEY_2: 'second', GEMINI_API_KEY_1: 'first', GEMINI_API_KEY_3: 'primary' });
  assert.deepEqual(keys, ['primary', 'first', 'second']);
});

test('uses supported default primary and fallback model identifiers', () => {
  const previousPrimary = process.env.GEMINI_MODEL;
  const previousFallback = process.env.GEMINI_FALLBACK_MODEL;
  delete process.env.GEMINI_MODEL;
  delete process.env.GEMINI_FALLBACK_MODEL;
  assert.deepEqual(getGeminiModels(), ['gemini-3.8-flash', 'gemini-3.5-flash-lite']);
  if (previousPrimary === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = previousPrimary;
  if (previousFallback === undefined) delete process.env.GEMINI_FALLBACK_MODEL; else process.env.GEMINI_FALLBACK_MODEL = previousFallback;
});

test('retries only transient provider and network failures', () => {
  assert.equal(isTransientGeminiError({ status: 503 }), true);
  assert.equal(isTransientGeminiError({ status: 429 }), true);
  assert.equal(isTransientGeminiError({ code: 'ETIMEDOUT' }), true);
  assert.equal(isTransientGeminiError({ status: 401 }), false);
  assert.equal(isTransientGeminiError({ status: 400 }), false);
  assert.equal(isTransientGeminiError({ name: 'AbortError', code: 20 }), true);
});

test('identifies unavailable model errors so an explicitly configured fallback can be tried', () => {
  assert.equal(isModelAvailabilityError({ status: 404, message: 'model not found' }), true);
  assert.equal(isModelAvailabilityError({ message: 'resource not available for this model' }), true);
  assert.equal(isModelAvailabilityError({ status: 401, message: 'invalid API key' }), false);
});
