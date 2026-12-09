import test from 'node:test';
import assert from 'node:assert/strict';
import ApiRateLimit from '../models/ApiRateLimit.js';
import { assessmentRateLimit, assessmentRateLimitInternals } from './assessmentRateLimit.js';

const withBucketStore = async (fn) => {
  const original = ApiRateLimit.findOneAndUpdate;
  const buckets = new Map();
  ApiRateLimit.findOneAndUpdate = async (filter, update) => {
    const key = `${filter.subject}:${filter.operation}:${filter.windowStartedAt.toISOString()}`;
    const current = buckets.get(key);
    if (current && current.count >= filter.count.$lt) return null;
    const next = { ...(current || { count: 0 }), count: (current?.count || 0) + update.$inc.count };
    buckets.set(key, next);
    return next;
  };
  try { return await fn(buckets); } finally { ApiRateLimit.findOneAndUpdate = original; }
};

const invoke = async (middleware, userId = 'user-a') => {
  const headers = {}; let passed;
  const req = { user: { _id: userId }, body: { userId: 'other-user' } };
  const res = { set: (name, value) => { headers[name] = value; } };
  await middleware(req, res, error => { passed = error || 'next'; });
  return { passed, headers };
};

test('durable per-user limits allow requests below the operation limit and reject excess with 429', async () => {
  await withBucketStore(async () => {
    const middleware = assessmentRateLimit('test_generation', 2);
    assert.equal((await invoke(middleware)).passed, 'next');
    assert.equal((await invoke(middleware)).passed, 'next');
    const exceeded = await invoke(middleware);
    assert.equal(exceeded.passed.statusCode, 429);
    assert.ok(Number(exceeded.headers['Retry-After']) > 0);
  });
});

test('different authenticated users have independent limits and body user IDs are ignored', async () => {
  await withBucketStore(async () => {
    const middleware = assessmentRateLimit('test_identity', 1);
    assert.equal((await invoke(middleware, 'user-a')).passed, 'next');
    assert.equal((await invoke(middleware, 'user-b')).passed, 'next');
    assert.equal((await invoke(middleware, 'user-a')).passed.statusCode, 429);
  });
});

test('concurrent calls cannot exceed a bucket allowance', async () => {
  await withBucketStore(async () => {
    const calls = await Promise.all(Array.from({ length: 8 }, () => assessmentRateLimitInternals.consume({ subject: 'user:concurrent', operation: 'test_concurrent', limit: 3, windowMs: 60_000 })));
    assert.equal(calls.filter(call => call.allowed).length, 3);
    assert.equal(calls.filter(call => !call.allowed).length, 5);
  });
});

test('persisted bucket state survives middleware re-creation and expired windows use a fresh bucket', async () => {
  await withBucketStore(async () => {
    const first = assessmentRateLimit('test_restart', 1);
    assert.equal((await invoke(first)).passed, 'next');
    const afterRestart = assessmentRateLimit('test_restart', 1);
    assert.equal((await invoke(afterRestart)).passed.statusCode, 429);
    const old = new Date('2025-01-01T00:00:00.000Z');
    const later = new Date(old.getTime() + 60_000);
    assert.equal((await assessmentRateLimitInternals.consume({ subject: 'user:window', operation: 'test_window', limit: 1, windowMs: 60_000, now: old })).allowed, true);
    assert.equal((await assessmentRateLimitInternals.consume({ subject: 'user:window', operation: 'test_window', limit: 1, windowMs: 60_000, now: later })).allowed, true);
  });
});

test('all protected assessment operation classes have distinct configurable defaults', () => {
  const config = assessmentRateLimitInternals.operationConfig;
  assert.equal(config('generation', 4).limit, 4);
  assert.equal(config('execution', 20).limit, 20);
  assert.equal(config('prediction_reveal', 6).limit, 6);
  assert.equal(config('submission', 6).limit, 6);
  assert.equal(config('aggregation_retry', 10).limit, 10);
});

test('global configuration is strict while missing or invalid per-user limits retain safe defaults', () => {
  const oldGlobal = process.env.ASSESSMENT_GLOBAL_RATE_LIMIT_GENERATION;
  const oldUser = process.env.ASSESSMENT_RATE_LIMIT_GENERATION;
  try {
    process.env.ASSESSMENT_RATE_LIMIT_GENERATION = '5abc';
    assert.equal(assessmentRateLimitInternals.operationConfig('generation', 4).limit, 4);
    for (const value of ['5abc', '-1', '1.5', 'Infinity', '1000001']) {
      process.env.ASSESSMENT_GLOBAL_RATE_LIMIT_GENERATION = value;
      assert.throws(() => assessmentRateLimitInternals.operationConfig('generation', 4));
    }
    process.env.ASSESSMENT_GLOBAL_RATE_LIMIT_GENERATION = '0';
    assert.equal(assessmentRateLimitInternals.operationConfig('generation', 4).globalLimit, 0);
  } finally {
    if (oldGlobal === undefined) delete process.env.ASSESSMENT_GLOBAL_RATE_LIMIT_GENERATION; else process.env.ASSESSMENT_GLOBAL_RATE_LIMIT_GENERATION = oldGlobal;
    if (oldUser === undefined) delete process.env.ASSESSMENT_RATE_LIMIT_GENERATION; else process.env.ASSESSMENT_RATE_LIMIT_GENERATION = oldUser;
  }
});

test('enabled global caps are enforced with consistent rate-limit response headers', async () => {
  const prior = process.env.ASSESSMENT_GLOBAL_RATE_LIMIT_TEST_GLOBAL;
  process.env.ASSESSMENT_GLOBAL_RATE_LIMIT_TEST_GLOBAL = '1';
  try {
    await withBucketStore(async () => {
      const middleware = assessmentRateLimit('test_global', 5);
      assert.equal((await invoke(middleware, 'user-a')).passed, 'next');
      const denied = await invoke(middleware, 'user-b');
      assert.equal(denied.passed.statusCode, 429);
      assert.equal(denied.headers['X-RateLimit-Limit'], '1');
      assert.equal(denied.headers['X-RateLimit-Remaining'], '0');
      assert.ok(Number(denied.headers['Retry-After']) > 0);
    });
  } finally {
    if (prior === undefined) delete process.env.ASSESSMENT_GLOBAL_RATE_LIMIT_TEST_GLOBAL; else process.env.ASSESSMENT_GLOBAL_RATE_LIMIT_TEST_GLOBAL = prior;
  }
});
