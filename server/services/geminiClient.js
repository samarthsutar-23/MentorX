import { GoogleGenAI } from '@google/genai';
import AppError from '../utils/AppError.js';

let client;
export const getGeminiClient = () => {
  if (!process.env.GEMINI_API_KEY) throw new AppError('AI service is not configured. Ask an administrator to set GEMINI_API_KEY on the server.', 503);
  if (!client) client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
};
export const geminiModel = () => process.env.GEMINI_MODEL || 'gemini-3.6-flash';
