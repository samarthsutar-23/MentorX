import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveApiBaseUrl } from './apiConfig.js';

test('normalizes configured API roots with or without /api', () => {
  const location = { hostname: 'localhost', protocol: 'http:', origin: 'http://localhost:5173' };
  assert.equal(resolveApiBaseUrl('http://localhost:5000', location), 'http://localhost:5000/api');
  assert.equal(resolveApiBaseUrl('http://api.example.test/api/', location), 'http://api.example.test/api');
});

test('uses the backend port on localhost and same-origin API for hosted names', () => {
  assert.equal(resolveApiBaseUrl('', { hostname: 'localhost', protocol: 'http:', origin: 'http://localhost:5173' }), 'http://localhost:5000/api');
  assert.equal(resolveApiBaseUrl('', { hostname: 'mentorx.test', protocol: 'https:', origin: 'https://mentorx.test' }), 'https://mentorx.test/api');
});
