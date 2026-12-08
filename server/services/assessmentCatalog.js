export const ASSESSMENT_CATALOG_VERSION = 1;

export const ASSESSMENT_MODULES = Object.freeze([
  Object.freeze({ id: 'adaptive_quiz', name: 'AI Adaptive Quiz', weight: 20 }),
  Object.freeze({ id: 'coding', name: 'AI Coding Assessment', weight: 35 }),
  Object.freeze({ id: 'code_prediction', name: 'Code Modification and Output Prediction', weight: 20 }),
  Object.freeze({ id: 'conceptual', name: 'AI Conceptual Understanding Assessment', weight: 25 }),
]);

export const PROFICIENCY_THRESHOLDS = Object.freeze([
  Object.freeze({ level: 'Beginner', min: 0, max: 49.99 }),
  Object.freeze({ level: 'Intermediate', min: 50, max: 74.99 }),
  Object.freeze({ level: 'Advanced', min: 75, max: 100 }),
]);

export const DEFAULT_ASSESSMENT_POLICY = Object.freeze({
  cycleExpiryDays: 14,
  maxAttemptsPerModule: 3,
});

const positiveIntegerSetting = (env, name, defaultValue, maximum) => {
  const raw = env[name];
  if (raw === undefined || raw === '') return defaultValue;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new RangeError(`${name} must be a whole number between 1 and ${maximum}.`);
  }
  return parsed;
};

/** Read configurable policy without exposing any unrelated environment values. */
export const getAssessmentPolicy = (env = process.env) => Object.freeze({
  cycleExpiryDays: positiveIntegerSetting(env, 'ASSESSMENT_CYCLE_EXPIRY_DAYS', DEFAULT_ASSESSMENT_POLICY.cycleExpiryDays, 365),
  maxAttemptsPerModule: positiveIntegerSetting(env, 'ASSESSMENT_MAX_ATTEMPTS_PER_MODULE', DEFAULT_ASSESSMENT_POLICY.maxAttemptsPerModule, 20),
});

export const validateAssessmentModules = (modules = ASSESSMENT_MODULES) => {
  if (!Array.isArray(modules) || modules.length !== ASSESSMENT_MODULES.length) {
    throw new TypeError('Assessment catalog must contain exactly the four configured modules.');
  }

  const expectedById = new Map(ASSESSMENT_MODULES.map((module) => [module.id, module.weight]));
  const seen = new Set();
  let totalWeight = 0;

  for (const module of modules) {
    if (!module || !expectedById.has(module.id) || seen.has(module.id)) {
      throw new TypeError('Assessment catalog contains an unknown or duplicate module.');
    }
    if (!Number.isFinite(module.weight) || module.weight < 0 || module.weight !== expectedById.get(module.id)) {
      throw new RangeError(`Assessment module ${module.id} must use its approved fixed weight.`);
    }
    seen.add(module.id);
    totalWeight += module.weight;
  }

  if (seen.size !== expectedById.size || Math.abs(totalWeight - 100) > 1e-9) {
    throw new RangeError('Assessment module weights must include all approved modules and total 100.');
  }
  return true;
};

export const getAssessmentCatalog = (env = process.env) => {
  validateAssessmentModules();
  return Object.freeze({
    version: ASSESSMENT_CATALOG_VERSION,
    modules: ASSESSMENT_MODULES,
    proficiencyThresholds: PROFICIENCY_THRESHOLDS,
    policy: getAssessmentPolicy(env),
  });
};

export const proficiencyForScore = (score) => {
  if (!Number.isFinite(score) || score < 0 || score > 100) return null;
  return PROFICIENCY_THRESHOLDS.find(({ min, max }) => score >= min && score <= max)?.level ?? null;
};
