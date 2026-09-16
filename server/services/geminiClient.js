import { GoogleGenAI } from '@google/genai';
import AppError from '../utils/AppError.js';

let client;
export const getGeminiClient = () => {
  if (!process.env.GEMINI_API_KEY) throw new AppError('AI service is not configured. Ask an administrator to set GEMINI_API_KEY on the server.', 503);
  if (!client) client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
};
export const geminiModel = () => process.env.GEMINI_MODEL || 'gemini-3.6-flash';

// Shared generation entry point keeps every Gemini-backed feature on the
// existing client, API-key handling, and configured model.
export const generateGeminiText = async (prompt, options = {}) => {
  const { systemInstruction, responseMimeType, responseJsonSchema, temperature } = options;
  const config = {
    ...(systemInstruction && { systemInstruction }),
    ...(responseMimeType && { responseMimeType }),
    ...(responseJsonSchema && { responseJsonSchema }),
    ...(typeof temperature === 'number' && { temperature })
  };
  const response = await getGeminiClient().models.generateContent({
    model: geminiModel(),
    contents: prompt,
    ...(Object.keys(config).length && { config })
  });
  return response.text;
};
