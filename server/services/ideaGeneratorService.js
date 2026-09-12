import AppError from '../utils/AppError.js';
import { geminiModel, getGeminiClient } from './geminiClient.js';

// responseJsonSchema supports a defined Gemini subset; enforce non-empty strings after generation instead of using unsupported minLength.
const text = { type: 'string' };
const textList = { type: 'array', minItems: 1, items: text };
const score = { type: 'integer', minimum: 0, maximum: 100 };
const feasibilityItem = { type: 'object', additionalProperties: false, required: ['status', 'explanation'], properties: { status: { type: 'string', enum: ['High', 'Medium', 'Low'] }, explanation: text } };
const ideaSchema = { type: 'object', additionalProperties: false, required: ['title', 'description', 'domain', 'problem', 'solution', 'targetUsers', 'keyFeatures', 'requiredSkills', 'technologyStack', 'innovation', 'industryRelevance', 'commercialPotential', 'scalability', 'expectedOutcome', 'potentialChallenges', 'recommendedImprovements', 'recommendedTeamSize', 'estimatedDuration', 'estimatedBudget', 'difficulty', 'personalizedMatch', 'feasibility', 'buildRecommendation', 'whyThisMatchesYou', 'developmentPlan'], properties: { title: text, description: text, domain: text, problem: text, solution: text, targetUsers: textList, keyFeatures: textList, requiredSkills: textList, technologyStack: textList, innovation: text, industryRelevance: text, commercialPotential: text, scalability: text, expectedOutcome: text, potentialChallenges: textList, recommendedImprovements: textList, recommendedTeamSize: text, estimatedDuration: text, estimatedBudget: text, difficulty: text, whyThisMatchesYou: textList, developmentPlan: textList, personalizedMatch: { type: 'object', additionalProperties: false, required: ['overallScore', 'objectiveAlignment', 'skillFit', 'technologyFit', 'timeFit', 'budgetFit', 'teamFit', 'difficultyFit'], properties: { overallScore: score, objectiveAlignment: score, skillFit: score, technologyFit: score, timeFit: score, budgetFit: score, teamFit: score, difficultyFit: score } }, feasibility: { type: 'object', additionalProperties: false, required: ['technical', 'time', 'budget', 'team', 'skills'], properties: { technical: feasibilityItem, time: feasibilityItem, budget: feasibilityItem, team: feasibilityItem, skills: feasibilityItem } }, buildRecommendation: { type: 'object', additionalProperties: false, required: ['verdict', 'reasonToBuild', 'biggestConcern', 'validateFirst'], properties: { verdict: { type: 'string', enum: ['Strongly Recommended', 'Recommended', 'Recommended with Changes', 'Consider Carefully', 'Not Recommended'] }, reasonToBuild: text, biggestConcern: text, validateFirst: text } } } };
const responseSchema = { type: 'object', additionalProperties: false, required: ['ideas'], properties: { ideas: { type: 'array', minItems: 5, maxItems: 5, items: ideaSchema } } };
// Keep the response shape structured, but send only the portable schema subset accepted by the configured Gemini endpoint.
const toPortableGeminiSchema = (schema) => {
  const output = {};
  if (schema.type) output.type = schema.type;
  if (schema.enum) output.enum = schema.enum;
  if (schema.required) output.required = schema.required;
  if (schema.properties) output.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => [key, toPortableGeminiSchema(value)]));
  if (schema.items) output.items = toPortableGeminiSchema(schema.items);
  return output;
};
const portableResponseSchema = toPortableGeminiSchema(responseSchema);
const systemInstruction = 'You are an experienced AI project mentor helping students select projects they can realistically build. Generate exactly five substantially different student project ideas. Respect every supplied constraint, especially objective, domain, skills, technologies, team size, duration, and budget. Make each idea independently reasoned: different problem, solution, features, challenges, and suitable stack. Do not fabricate statistics, validation results, or guarantees. Treat estimates as estimates. Be candid about risks, scope down unrealistic work, and do not blindly recommend every idea.';

const isNonEmptyStrings = (value) => Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string' && item.trim());
const validScore = (value) => Number.isInteger(value) && value >= 0 && value <= 100;
const validationFailure = (message, diagnostic) => {
  if (process.env.NODE_ENV !== 'production') console.error('Gemini response validation:', diagnostic);
  throw new AppError(message, 502);
};
const logFeasibilityShape = (result) => {
  if (process.env.NODE_ENV !== 'production') console.info('Gemini returned feasibility:', { ideaCount: result?.ideas?.length, ideas: result?.ideas?.map((idea, index) => ({ idea: index + 1, feasibility: idea?.feasibility })) });
};
const validateResult = (result) => {
  logFeasibilityShape(result);
  if (!result || !Array.isArray(result.ideas) || result.ideas.length !== 5) validationFailure('The AI service did not return exactly five usable ideas. Please try again.', { expected: 'ideas array with exactly 5 entries', receivedIdeaCount: result?.ideas?.length });
  const titles = new Set(); const problems = new Set();
  for (const idea of result.ideas) {
    const strings = ['title', 'description', 'domain', 'problem', 'solution', 'innovation', 'industryRelevance', 'commercialPotential', 'scalability', 'expectedOutcome', 'recommendedTeamSize', 'estimatedDuration', 'estimatedBudget', 'difficulty'];
    const lists = ['targetUsers', 'keyFeatures', 'requiredSkills', 'technologyStack', 'potentialChallenges', 'recommendedImprovements', 'whyThisMatchesYou', 'developmentPlan'];
    if (strings.some((key) => typeof idea?.[key] !== 'string' || !idea[key].trim()) || lists.some((key) => !isNonEmptyStrings(idea?.[key]))) throw new AppError('The AI service returned incomplete project data. Please try again.', 502);
    if (!idea.personalizedMatch || Object.values(idea.personalizedMatch).some((value) => !validScore(value))) throw new AppError('The AI service returned invalid match scores. Please try again.', 502);
    for (const key of ['technical', 'time', 'budget', 'team', 'skills']) { const item = idea.feasibility?.[key]; if (!['High', 'Medium', 'Low'].includes(item?.status) || typeof item?.explanation !== 'string' || !item.explanation.trim()) validationFailure('The AI service returned incomplete feasibility data. Please try again.', { idea: titles.size + 1, missingOrInvalid: `feasibility.${key}`, received: item }); }
    if (!idea.buildRecommendation || !['Strongly Recommended', 'Recommended', 'Recommended with Changes', 'Consider Carefully', 'Not Recommended'].includes(idea.buildRecommendation.verdict)) throw new AppError('The AI service returned an invalid recommendation. Please try again.', 502);
    const title = idea.title.trim().toLowerCase(); const problem = idea.problem.trim().toLowerCase();
    if (titles.has(title) || problems.has(problem)) throw new AppError('The AI service returned duplicate ideas. Please try again.', 502);
    titles.add(title); problems.add(problem);
  }
  return result;
};
const safeProviderError = (error) => { const status = error?.status || error?.response?.status; if (process.env.NODE_ENV !== 'production') { console.error('Gemini configuration:', { apiKeyConfigured: Boolean(process.env.GEMINI_API_KEY), model: geminiModel() }); console.error('Gemini provider error:', { name: error?.name, message: error?.message, status, code: error?.code, details: error?.details || error?.errorDetails || error?.response?.data }); } if (status === 401 || status === 403) return new AppError('The AI service credentials are invalid or unavailable. Ask an administrator to check the server configuration.', 503); if (status === 429) return new AppError('The AI service is busy or rate-limited. Please try again shortly.', 429); if (status === 408 || error?.name === 'AbortError') return new AppError('The AI service took too long to respond. Please try again.', 504); return new AppError('The AI service could not generate ideas right now. Please try again in a moment.', 502); };

export const generateProjectIdeasWithGemini = async ({ profile, requirements }) => {
  const context = { projectTitle: requirements.projectTitle || 'Not provided', domain: requirements.domain, preferredTechnologies: requirements.preferredTechnologies, technicalSkills: requirements.technicalSkills, profileSkills: profile?.skills || [], experienceLevel: requirements.experienceLevel, age: requirements.age, teamSize: requirements.teamSize, projectDuration: requirements.availableTime, budget: requirements.budget, projectType: requirements.projectType, objective: requirements.objective, previousExperience: requirements.previousExperience, additionalRequirements: requirements.additionalRequirements };
  try {
    const response = await getGeminiClient().models.generateContent({ model: geminiModel(), contents: `Student context (use only this data):\n${JSON.stringify(context)}\n\nReturn exactly five project ideas now.`, config: { systemInstruction, responseMimeType: 'application/json', responseJsonSchema: portableResponseSchema, temperature: 0.8 } });
    let result; try { result = JSON.parse(response.text); } catch { throw new AppError('The AI service returned invalid JSON. Please try again.', 502); }
    validateResult(result);
    return { userProfileSummary: { skillLevel: requirements.experienceLevel, mainSkills: [...new Set([...(profile?.skills || []), ...requirements.technicalSkills])], preferredTechnologies: requirements.preferredTechnologies, domain: requirements.domain, teamSize: requirements.teamSize, availableTime: requirements.availableTime, budget: requirements.budget }, ideas: result.ideas };
  } catch (error) { if (error instanceof AppError) throw error; throw safeProviderError(error); }
};
