import AppError from '../utils/AppError.js';
import { geminiModel, getGeminiClient } from './geminiClient.js';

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

const safeProviderError = (error) => {
  const status = error?.status || error?.response?.status;
  if (process.env.NODE_ENV !== 'production') console.error('Gemini problem statement error:', { name: error?.name, message: error?.message, status });
  if (status === 401 || status === 403) return new AppError('The AI service credentials are invalid or unavailable. Ask an administrator to check the server configuration.', 503);
  if (status === 429) return new AppError('The AI service is busy or rate-limited. Please try again shortly.', 429);
  if (status === 408 || error?.name === 'AbortError') return new AppError('The AI service took too long to respond. Please try again.', 504);
  return new AppError('The AI service could not generate a problem statement right now. Please try again in a moment.', 502);
};

export const generateProblemStatementWithGemini = async ({ project }) => {
  const input = {
    projectTitle: project.projectTitle, projectDescription: project.projectDescription,
    domain: project.domain, targetUsers: project.targetUsers, existingProblem: project.existingProblem,
    currentSolution: project.currentSolution || 'Not provided', proposedSolution: project.proposedSolution,
    projectObjective: project.projectObjective, additionalRequirements: project.additionalRequirements || 'Not provided',
    ...(project.savedIdeaContext && { savedIdeaContext: project.savedIdeaContext }),
  };
  try {
    const response = await getGeminiClient().models.generateContent({
      model: geminiModel(),
      contents: `Project information (use only this information):\n${JSON.stringify(input)}\n\nGenerate the problem statement document now.`,
      config: { systemInstruction, responseMimeType: 'application/json', responseJsonSchema: portableResponseSchema, temperature: 0.35 },
    });
    let result;
    try { result = JSON.parse(response.text); } catch { throw new AppError('The AI service returned invalid JSON. Please try again.', 502); }
    return validateResult(result);
  } catch (error) { if (error instanceof AppError) throw error; throw safeProviderError(error); }
};
