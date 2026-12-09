import { getGeminiApiKeys } from '../services/geminiClient.js';

const requireValue = (name, value) => {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} must be configured before the server starts.`);
  return value.trim();
};
const requireUrl = (name, value, protocols) => {
  const raw = requireValue(name, value);
  let url;
  try { url = new URL(raw); } catch { throw new Error(`${name} must be a valid URL.`); }
  if (!protocols.includes(url.protocol)) throw new Error(`${name} must use one of: ${protocols.join(', ')}.`);
  return url;
};
const strictOptionalInteger = (name, value, minimum, maximum) => {
  if (value === undefined || value === '') return;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) throw new Error(`${name} must be an integer from ${minimum} to ${maximum}.`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) throw new Error(`${name} must be an integer from ${minimum} to ${maximum}.`);
};

// Deliberately returns only non-sensitive metadata for safe diagnostics/tests.
export const validateRuntimeConfiguration = (env = process.env) => {
  requireUrl('MONGODB_URI', env.MONGODB_URI, ['mongodb:', 'mongodb+srv:']);
  requireValue('JWT_SECRET', env.JWT_SECRET);
  if (!getGeminiApiKeys(env).length) throw new Error('GEMINI_API_KEY or GEMINI_API_KEY_n must be configured before the server starts.');
  requireUrl('JUDGE0_URL', env.JUDGE0_URL, ['http:', 'https:']);
  for (const name of ['GEMINI_MAX_ATTEMPTS', 'GEMINI_RETRY_BASE_DELAY_MS', 'GEMINI_REQUEST_TIMEOUT_MS']) {
    const ranges = { GEMINI_MAX_ATTEMPTS: [1, 6], GEMINI_RETRY_BASE_DELAY_MS: [1, 5000], GEMINI_REQUEST_TIMEOUT_MS: [1, 60000] };
    strictOptionalInteger(name, env[name], ...ranges[name]);
  }
  return {
    mongoConfigured: true,
    jwtConfigured: true,
    geminiKeyCount: getGeminiApiKeys(env).length,
    judge0ApiKeyConfigured: Boolean(env.JUDGE0_API_KEY?.trim()),
    judge0UrlConfigured: true,
  };
};
