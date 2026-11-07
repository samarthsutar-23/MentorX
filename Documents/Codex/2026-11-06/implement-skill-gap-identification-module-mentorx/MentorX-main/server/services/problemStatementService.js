import AppError from '../utils/AppError.js';
import { generateGeminiText } from './geminiClient.js';

const text = { type: 'string' };
const textList = { type: 'array', items: text };
const responseSchema = {
  type: 'object', additionalProperties: false,
  required: ['projectTitle', 'problemStatement', 'background', 'existingSituation', 'limitations', 'proposedSolution', 'targetUsers', 'objectives', 'scope', 'expectedBenefits', 'expectedOutcome'],
  properties: {
    projectTitle: text, problemStatement: text, background: text, existingSituation: text,
    limitations: textList, proposedSolution: text, targetUsers: textList, objectives: textList,
    scope: textList, expectedBenefits: textList, expectedOutcome: text,
  },
};
const toPortableGeminiSchema = (schema) => {
  const output = {};
  if (schema.type) output.type = schema.type;
  if (schema.required) output.required = schema.required;
  if (schema.properties) output.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => [key, toPortableGeminiSchema(value)]));
  if (schema.items) output.items = toPortableGeminiSchema(schema.items);
  return output;
};
const portableResponseSchema = toPortableGeminiSchema(responseSchema);

const isText = (value) => typeof value === 'string' && value.trim().length > 0;
const isTextList = (value, min = 1) => Array.isArray(value) && value.length >= min && value.every(isText);
const validateResult = (result) => {
  const textFields = ['projectTitle', 'problemStatement', 'background', 'existingSituation', 'proposedSolution', 'expectedOutcome'];
  const listFields = ['limitations', 'targetUsers', 'scope', 'expectedBenefits'];
  if (!result || textFields.some((key) => !isText(result[key])) || listFields.some((key) => !isTextList(result[key])) || !isTextList(result.objectives, 4) || result.objectives.length > 6) {
    throw new AppError('The AI service returned an incomplete problem statement. Please try again.', 502);
  }
  return Object.fromEntries(Object.keys(responseSchema.properties).map((key) => [key, result[key]]));
};

const systemInstruction = `You are an experienced academic project mentor, software architect, and technical documentation expert. Create a professional, project-specific problem statement document using only the supplied project information. Do not invent statistics, percentages, market figures, user counts, research findings, citations, results, or guarantees. If an assumption is necessary, state it as an assumption without presenting it as a fact. Return only the requested JSON, with exactly the defined fields. Write 4 to 6 concrete, project-specific objectives. Avoid generic filler and avoid markdown.`;

export const generateProblemStatementWithGemini = async ({ project }) => {
  const input = {
    projectTitle: project.projectTitle, projectDescription: project.projectDescription,
    domain: project.domain, targetUsers: project.targetUsers, existingProblem: project.existingProblem,
    currentSolution: project.currentSolution || 'Not provided', proposedSolution: project.proposedSolution,
    projectObjective: project.projectObjective, additionalRequirements: project.additionalRequirements || 'Not provided',
    ...(project.savedIdeaContext && { savedIdeaContext: project.savedIdeaContext }),
  };
  const responseText = await generateGeminiText(`Project information (use only this information):\n${JSON.stringify(input)}\n\nGenerate the problem statement document now.`, { systemInstruction, responseMimeType: 'application/json', responseJsonSchema: portableResponseSchema, temperature: 0.35 });
  let result;
  try { result = JSON.parse(responseText); } catch { throw new AppError('The AI service returned invalid JSON. Please try again.', 502); }
  return validateResult(result);
};
