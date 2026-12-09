import { GoogleGenAI } from '@google/genai';
import AppError from '../utils/AppError.js';

const DEFAULT_MODEL = 'gemini-3.8-flash';
const DEFAULT_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_MAX_ATTEMPTS = 4;
const DEFAULT_RETRY_BASE_DELAY_MS = 500;
// Large structured outputs (such as roadmaps) can legitimately exceed 25 seconds.
// The environment variable still overrides this and the existing 60-second cap remains.
const DEFAULT_TIMEOUT_MS = 45000;
const clients = new Map();

const positiveInteger = (value, fallback, maximum) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, maximum) : fallback;
};

export const getGeminiApiKeys = (env = process.env) => {
  const numberedKeys = Object.entries(env)
    .filter(([name, value]) => /^GEMINI_API_KEY_\d+$/.test(name) && value?.trim())
    .sort(([left], [right]) => Number(left.slice('GEMINI_API_KEY_'.length)) - Number(right.slice('GEMINI_API_KEY_'.length)))
    .map(([, value]) => value.trim());
  const primaryKey = env.GEMINI_API_KEY?.trim();
  return [...new Set([primaryKey, ...numberedKeys].filter(Boolean))];
};

export const geminiModel = () => process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
export const geminiFallbackModel = () => process.env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL;
export const getGeminiModels = () => [...new Set([geminiModel(), geminiFallbackModel()].filter(Boolean))];

const getRequestSettings = () => ({
  maxAttempts: positiveInteger(process.env.GEMINI_MAX_ATTEMPTS, DEFAULT_MAX_ATTEMPTS, 6),
  retryBaseDelayMs: positiveInteger(process.env.GEMINI_RETRY_BASE_DELAY_MS, DEFAULT_RETRY_BASE_DELAY_MS, 5000),
  timeoutMs: positiveInteger(process.env.GEMINI_REQUEST_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, 60000),
});

const getStatus = (error) => {
  const directStatus = error?.status || error?.response?.status;
  if (Number.isInteger(directStatus)) return directStatus;
  const match = String(error?.message || '').match(/(?:"code"\s*:\s*|HTTP\s+)(\d{3})/i);
  return match ? Number(match[1]) : undefined;
};

const safeDiagnostic = (value, maximum = 1500) => {
  if (value === undefined || value === null) return undefined;
  const serialized = typeof value === 'string' ? value : JSON.stringify(value);
  return serialized
    .replace(/(api[_-]?key|key)=([^\s&"']+)/gi, '$1=[REDACTED]')
    .replace(/AIza[\w-]+/g, '[REDACTED]')
    .slice(0, maximum);
};

const providerDiagnostics = (error, status, timeoutMs) => ({
  status,
  code: error?.code,
  name: error?.name,
  message: safeDiagnostic(error?.message),
  details: safeDiagnostic(error?.details || error?.errorDetails || error?.response?.data?.error),
  timedOut: ['AbortError', 'TimeoutError'].includes(error?.name) || error?.code === 'ETIMEDOUT',
  timeoutMs,
});

const isTemporaryNetworkError = (error) => ['AbortError', 'TimeoutError'].includes(error?.name)
  || ['ECONNRESET', 'ECONNREFUSED', 'ENETUNREACH', 'ENOTFOUND', 'ETIMEDOUT', 'EAI_AGAIN'].includes(error?.code)
  || /network error|fetch failed|socket hang up|timed? out/i.test(String(error?.message || ''));

export const isTransientGeminiError = (error) => [408, 429, 500, 502, 503, 504].includes(getStatus(error)) || isTemporaryNetworkError(error);
export const isModelAvailabilityError = (error) => {
  const status = getStatus(error);
  return status === 404 || /(?:model|resource).*(?:not found|not available|unsupported)|not found.*(?:model|resource)/i.test(String(error?.message || ''));
};

const toProviderAppError = (error) => {
  const status = getStatus(error);
  if (status === 401 || status === 403) return new AppError('AI service authentication failed. Please check the Gemini API configuration.', 503);
  if (status === 400) return new AppError('The AI provider rejected this request. Please review the supplied project details and try again.', 400);
  if (status === 404) return new AppError('The configured Gemini model is unavailable. Please check the Gemini API configuration.', 503);
  if (status === 429) return new AppError('The AI service quota is currently exhausted. Please try again later.', 503);
  if (status === 408 || ['AbortError', 'TimeoutError'].includes(error?.name)) return new AppError('The AI provider timed out. Please try again in a moment.', 504);
  if (isTransientGeminiError(error)) return new AppError('The AI provider is temporarily unavailable. Please try again in a moment.', 503);
  return new AppError('The AI service could not complete the request right now. Please try again in a moment.', 502);
};

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const getGeminiClientForKey = (apiKey) => {
  if (!clients.has(apiKey)) clients.set(apiKey, new GoogleGenAI({ apiKey }));
  return clients.get(apiKey);
};

export const getGeminiClient = () => {
  const [apiKey] = getGeminiApiKeys();
  if (!apiKey) throw new AppError('AI service is not configured. Ask an administrator to set GEMINI_API_KEY on the server.', 503);
  return getGeminiClientForKey(apiKey);
};

export const logGeminiConfiguration = () => {
  const keys = getGeminiApiKeys();
  console.info('Gemini configuration:', { apiKeyConfigured: keys.length > 0, model: geminiModel(), fallbackModel: geminiFallbackModel(), keyCount: keys.length });
};

export const generateGeminiContent = async ({ contents, config = {} }) => {
  const keys = getGeminiApiKeys();
  if (!keys.length) throw new AppError('AI service is not configured. Ask an administrator to set GEMINI_API_KEY on the server.', 503);
  const models = getGeminiModels();
  const candidates = models.flatMap((model) => keys.map((apiKey, keyIndex) => ({ model, apiKey, keyIndex })));
  const { maxAttempts, retryBaseDelayMs, timeoutMs } = getRequestSettings();
  const candidateAttempts = Math.max(maxAttempts, candidates.length);
  let lastError;

  for (let attempt = 0; attempt < candidateAttempts; attempt += 1) {
    const candidate = candidates[attempt % candidates.length];
    if (attempt > 0) await wait(retryBaseDelayMs * (2 ** (attempt - 1)));
    try {
      return await getGeminiClientForKey(candidate.apiKey).models.generateContent({
        model: candidate.model,
        contents,
        config: { ...config, abortSignal: AbortSignal.timeout(timeoutMs) },
      });
    } catch (error) {
      lastError = error;
      const status = getStatus(error);
      const retryableCandidate = isTransientGeminiError(error) || isModelAvailabilityError(error);
      console.warn('Gemini provider request failed:', { ...providerDiagnostics(error, status, timeoutMs), model: candidate.model, attempt: attempt + 1, keyIndex: candidate.keyIndex, willRetry: retryableCandidate && attempt + 1 < candidateAttempts });
      // A configured fallback is meaningful for a model/resource 404. Do not
      // silently invent another model; only candidates from the environment are used.
      if (!retryableCandidate) throw toProviderAppError(error);
    }
  }
  throw toProviderAppError(lastError);
};

export const generateGeminiText = async (prompt, options = {}) => {
  const { systemInstruction, responseMimeType, responseJsonSchema, temperature, maxOutputTokens } = options;
  const config = { ...(systemInstruction && { systemInstruction }), ...(responseMimeType && { responseMimeType }), ...(responseJsonSchema && { responseJsonSchema }), ...(typeof temperature === 'number' && { temperature }), ...(Number.isInteger(maxOutputTokens) && { maxOutputTokens }) };
  const response = await generateGeminiContent({ contents: prompt, config });
  if (typeof response.text !== 'string' || !response.text.trim()) throw new AppError('The AI provider returned no generated text. Please retry.', 502);
  return response.text;
};
