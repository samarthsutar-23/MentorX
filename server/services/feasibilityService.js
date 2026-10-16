import AppError from '../utils/AppError.js';
import { generateGeminiText } from './geminiClient.js';

const categories = ['technicalFeasibility', 'skillFeasibility', 'timeFeasibility', 'financialFeasibility', 'dataFeasibility', 'resourceFeasibility', 'teamFeasibility', 'scalabilityFeasibility', 'commercialFeasibility'];
const categoryLabels = { technicalFeasibility: 'Technical', skillFeasibility: 'Skill', timeFeasibility: 'Time', financialFeasibility: 'Financial', dataFeasibility: 'Data', resourceFeasibility: 'Resource', teamFeasibility: 'Team', scalabilityFeasibility: 'Scalability', commercialFeasibility: 'Industry / Commercial' };
const classifications = ['Highly Feasible', 'Feasible', 'Moderately Feasible', 'Difficult', 'Not Feasible'];
const decisions = ['Proceed', 'Proceed with Modifications', 'Reduce Project Scope', 'Not Recommended'];
const text = { type: 'string' };
const textList = { type: 'array', items: text };
const score = { type: 'integer', minimum: 0, maximum: 100 };
const categorySchema = { type: 'object', additionalProperties: false, required: ['score', 'explanation', 'recommendations'], properties: { score, explanation: text, recommendations: textList } };
const responseSchema = {
  type: 'object', additionalProperties: false,
  required: ['overallFeasibility', ...categories, 'skillGaps', 'majorRisks', 'mvpRecommendation', 'finalRecommendation', 'personalizedRecommendations'],
  properties: {
    overallFeasibility: { type: 'object', additionalProperties: false, required: ['score', 'classification', 'summary'], properties: { score, classification: { type: 'string', enum: classifications }, summary: text } },
    ...Object.fromEntries(categories.map((key) => [key, categorySchema])),
    skillGaps: textList,
    majorRisks: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['risk', 'severity', 'impact', 'mitigation'], properties: { risk: text, severity: { type: 'string', enum: ['Low', 'Medium', 'High', 'Critical'] }, impact: text, mitigation: text } } },
    mvpRecommendation: { type: 'object', additionalProperties: false, required: ['needed', 'reason', 'mvpFeatures', 'futureFeatures'], properties: { needed: { type: 'boolean' }, reason: text, mvpFeatures: textList, futureFeatures: textList } },
    finalRecommendation: { type: 'object', additionalProperties: false, required: ['decision', 'reason'], properties: { decision: { type: 'string', enum: decisions }, reason: text } },
    personalizedRecommendations: textList
  }
};

const toPortableSchema = (schema) => {
  const output = {};
  for (const key of ['type', 'enum', 'required']) if (schema[key]) output[key] = schema[key];
  if (schema.properties) output.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => [key, toPortableSchema(value)]));
  if (schema.items) output.items = toPortableSchema(schema.items);
  return output;
};
const portableResponseSchema = toPortableSchema(responseSchema);
const cleanString = (value, maximum = 2000) => typeof value === 'string' ? value.trim().slice(0, maximum) : '';
const cleanList = (value, maximum = 12, itemMaximum = 240) => Array.isArray(value) ? [...new Set(value.map((item) => cleanString(item, itemMaximum)).filter(Boolean))].slice(0, maximum) : [];
const validScore = (value) => Number.isInteger(value) && value >= 0 && value <= 100;
const classificationFor = (value) => value >= 90 ? 'Highly Feasible' : value >= 75 ? 'Feasible' : value >= 60 ? 'Moderately Feasible' : value >= 40 ? 'Difficult' : 'Not Feasible';

export const validateFeasibilityInput = (body = {}) => {
  const errors = {};
  const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
  const ideaId = typeof body.ideaId === 'string' ? body.ideaId.trim() : '';
  const manual = body.manualProject && typeof body.manualProject === 'object' && !Array.isArray(body.manualProject) ? body.manualProject : null;
  if ((projectId || ideaId) && manual) errors.project = 'Select a saved idea or enter a manual project, not both.';
  if (!projectId && !ideaId && !manual) errors.project = 'Select a saved idea or provide manual project details.';
  const readList = (value, field) => {
    if (value !== undefined && !Array.isArray(value)) errors[field] = `${field} must be a list.`;
    return cleanList(value, 20, 120);
  };
  let manualProject = null;
  if (manual) {
    const title = cleanString(manual.title, 160); const description = cleanString(manual.description, 2000);
    if (!title) errors.manualTitle = 'Manual project title is required.';
    if (!description) errors.manualDescription = 'Manual project description is required.';
    manualProject = { title, description, techStack: readList(manual.techStack, 'manual techStack'), domain: cleanString(manual.domain, 120), projectType: cleanString(manual.projectType, 120), objective: cleanString(manual.objective, 1500), requiredSkills: readList(manual.requiredSkills, 'manual requiredSkills'), keyFeatures: readList(manual.keyFeatures, 'manual keyFeatures') };
  }
  const constraintsInput = body.constraints && typeof body.constraints === 'object' && !Array.isArray(body.constraints) ? body.constraints : {};
  if (body.constraints !== undefined && constraintsInput !== body.constraints) errors.constraints = 'Constraints must be an object.';
  const constraints = {};
  for (const field of ['availableTime', 'budget', 'teamSize', 'teamRoles', 'expectedUsers', 'dataRequirements', 'dataAvailability', 'resources', 'complexity', 'marketContext', 'deadline']) constraints[field] = cleanString(constraintsInput[field], 1000);
  if (Object.keys(errors).length) throw new AppError('Validation failed.', 400, errors);
  return { projectId, ideaId, manualProject, constraints };
};

const validateResponse = (result) => {
  if (!result || !validScore(result.overallFeasibility?.score) || !classifications.includes(result.overallFeasibility?.classification) || !cleanString(result.overallFeasibility?.summary)) throw new AppError('The AI service returned an invalid feasibility summary. Please try again.', 502);
  if (result.overallFeasibility.classification !== classificationFor(result.overallFeasibility.score)) throw new AppError('The AI service returned an inconsistent feasibility classification. Please try again.', 502);
  const output = { overallFeasibility: { score: result.overallFeasibility.score, classification: result.overallFeasibility.classification, summary: cleanString(result.overallFeasibility.summary) } };
  for (const key of categories) {
    const item = result[key];
    if (!validScore(item?.score) || !cleanString(item.explanation) || !Array.isArray(item.recommendations)) throw new AppError(`The AI service returned invalid ${categoryLabels[key]} feasibility data. Please try again.`, 502);
    output[key] = { score: item.score, explanation: cleanString(item.explanation), recommendations: cleanList(item.recommendations) };
  }
  if (!Array.isArray(result.skillGaps) || !Array.isArray(result.majorRisks) || !result.mvpRecommendation || !decisions.includes(result.finalRecommendation?.decision) || !cleanString(result.finalRecommendation.reason) || !Array.isArray(result.personalizedRecommendations)) throw new AppError('The AI service returned incomplete feasibility data. Please try again.', 502);
  output.skillGaps = cleanList(result.skillGaps);
  output.majorRisks = result.majorRisks.slice(0, 8).map((risk) => ({ risk: cleanString(risk?.risk, 600), severity: risk?.severity, impact: cleanString(risk?.impact, 1200), mitigation: cleanString(risk?.mitigation, 1200) }));
  if (output.majorRisks.some((risk) => !risk.risk || !['Low', 'Medium', 'High', 'Critical'].includes(risk.severity) || !risk.impact || !risk.mitigation)) throw new AppError('The AI service returned invalid risk data. Please try again.', 502);
  output.mvpRecommendation = { needed: result.mvpRecommendation.needed, reason: cleanString(result.mvpRecommendation.reason, 1600), mvpFeatures: cleanList(result.mvpRecommendation.mvpFeatures), futureFeatures: cleanList(result.mvpRecommendation.futureFeatures) };
  if (typeof output.mvpRecommendation.needed !== 'boolean' || !output.mvpRecommendation.reason || !Array.isArray(result.mvpRecommendation.mvpFeatures) || !Array.isArray(result.mvpRecommendation.futureFeatures)) throw new AppError('The AI service returned an invalid MVP recommendation. Please try again.', 502);
  output.finalRecommendation = { decision: result.finalRecommendation.decision, reason: cleanString(result.finalRecommendation.reason) };
  output.personalizedRecommendations = cleanList(result.personalizedRecommendations);
  return output;
};

const instruction = `You are a careful project feasibility mentor. Assess only the supplied user profile, project details, and stated constraints. Return the requested JSON only. Scores are informed estimates, not facts or guarantees. Do not invent market statistics, customer demand, regulations, costs, datasets, team members, timelines, technical capabilities, or validation results. If information is missing, explain the uncertainty and recommend validation. The final decision must be exactly one permitted value.`;

export const generateFeasibilityWithGemini = async ({ profile, projectSnapshot }) => {
  const context = { user: { skills: profile.skills || [], experience: profile.experience || '', interests: profile.interests || [] }, project: projectSnapshot };
  const responseText = await generateGeminiText(`Assess this project for this authenticated user.\n${JSON.stringify(context)}\n\nReturn the feasibility analysis now.`, { systemInstruction: instruction, responseMimeType: 'application/json', responseJsonSchema: portableResponseSchema, temperature: 0.25 });
  let parsed;
  try { parsed = JSON.parse(responseText); } catch { throw new AppError('The AI service returned invalid JSON. Please try again.', 502); }
  return validateResponse(parsed);
};
