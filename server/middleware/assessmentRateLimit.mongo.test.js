import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import ApiRateLimit from '../models/ApiRateLimit.js';
import { initializeAssessmentIndexes } from '../config/assessmentIndexes.js';
import { assessmentRateLimitInternals } from './assessmentRateLimit.js';

test('MongoDB integration: assessment limiter indexes and atomic counters', async (t) => {
  let server;
  try {
    server = await MongoMemoryServer.create();
    await mongoose.connect(server.getUri());
  } catch (error) {
    if (mongoose.connection.readyState) await mongoose.disconnect();
    await server?.stop();
    t.skip(`mongodb-memory-server unavailable: ${error.message}`);
    return;
  }
  try {
    await initializeAssessmentIndexes();
    const indexes = await ApiRateLimit.collection.listIndexes().toArray();
    assert.ok(indexes.some(index => JSON.stringify(index.key) === JSON.stringify({ subject: 1, operation: 1, windowStartedAt: 1 }) && index.unique));
    assert.ok(indexes.some(index => JSON.stringify(index.key) === JSON.stringify({ expiresAt: 1 }) && index.expireAfterSeconds === 0));

    const firstRequests = await Promise.all(Array.from({ length: 12 }, () => assessmentRateLimitInternals.consume({ subject: 'user:first', operation: 'generation', limit: 3, windowMs: 60_000 })));
    assert.equal(firstRequests.filter(result => result.allowed).length, 3);
    assert.equal(await ApiRateLimit.countDocuments({ subject: 'user:first', operation: 'generation' }), 1);

    const globalRequests = await Promise.all(Array.from({ length: 8 }, () => assessmentRateLimitInternals.consume({ subject: 'global', operation: 'execution', limit: 2, windowMs: 60_000 })));
    assert.equal(globalRequests.filter(result => result.allowed).length, 2);
    assert.equal((await assessmentRateLimitInternals.consume({ subject: 'user:other', operation: 'generation', limit: 1, windowMs: 60_000 })).allowed, true);
    assert.equal((await assessmentRateLimitInternals.consume({ subject: 'user:other', operation: 'submission', limit: 1, windowMs: 60_000 })).allowed, true);

    const old = new Date('2025-01-01T00:00:00.000Z'); const next = new Date(old.getTime() + 60_000);
    assert.equal((await assessmentRateLimitInternals.consume({ subject: 'user:rollover', operation: 'generation', limit: 1, windowMs: 60_000, now: old })).allowed, true);
    assert.equal((await assessmentRateLimitInternals.consume({ subject: 'user:rollover', operation: 'generation', limit: 1, windowMs: 60_000, now: next })).allowed, true);

    await mongoose.disconnect();
    await assert.rejects(() => assessmentRateLimitInternals.consume({ subject: 'user:db-down', operation: 'generation', limit: 1, windowMs: 60_000 }));
  } finally {
    if (mongoose.connection.readyState) await mongoose.disconnect();
    await server.stop();
  }
});
