import Assessment from '../models/Assessment.js';
import AssessmentCycle from '../models/AssessmentCycle.js';
import VerifiedSkillScore from '../models/VerifiedSkillScore.js';
import ApiRateLimit from '../models/ApiRateLimit.js';

const MODELS = [Assessment, AssessmentCycle, VerifiedSkillScore, ApiRateLimit];
const indexKey = keys => JSON.stringify(keys);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const requiredOptions = options => ({
  unique: Boolean(options.unique), sparse: Boolean(options.sparse),
  ...(options.expireAfterSeconds !== undefined && { expireAfterSeconds: options.expireAfterSeconds }),
  ...(options.partialFilterExpression && { partialFilterExpression: options.partialFilterExpression }),
});

const duplicateMatch = options => options.partialFilterExpression || (options.sparse ? { cycleId: { $exists: true } } : {});
const assertNoUniqueDuplicates = async (model, keys, options) => {
  if (!options.unique) return;
  const id = Object.fromEntries(Object.keys(keys).map(key => [key, `$${key}`]));
  const duplicates = await model.aggregate([
    { $match: duplicateMatch(options) },
    { $group: { _id: id, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
    { $limit: 1 }
  ]);
  if (duplicates.length) throw new Error(`Cannot create required unique index on ${model.modelName} (${Object.keys(keys).join(', ')}): duplicate records exist. Resolve duplicates with an operator-reviewed migration; no data was changed.`);
};

const verifyIndexes = async (model) => {
  const actual = await model.collection.listIndexes().toArray();
  for (const [keys, options] of model.schema.indexes()) {
    const expected = requiredOptions(options);
    const found = actual.find(index => indexKey(index.key) === indexKey(keys)
      && Boolean(index.unique) === expected.unique
      && Boolean(index.sparse) === expected.sparse
      && (expected.expireAfterSeconds === undefined || index.expireAfterSeconds === expected.expireAfterSeconds)
      && (!expected.partialFilterExpression || same(index.partialFilterExpression, expected.partialFilterExpression)));
    if (!found) throw new Error(`Required index verification failed for ${model.modelName} (${Object.keys(keys).join(', ')}).`);
  }
};

// Safe to run repeatedly: createIndexes adds declared indexes but never drops data or indexes.
export const initializeAssessmentIndexes = async () => {
  try {
    for (const model of MODELS) {
      for (const [keys, options] of model.schema.indexes()) await assertNoUniqueDuplicates(model, keys, options);
      await model.createIndexes();
      await verifyIndexes(model);
    }
  } catch (error) {
    throw new Error(`Assessment index initialization failed: ${error.message}`);
  }
};
