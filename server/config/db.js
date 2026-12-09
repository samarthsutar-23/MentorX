import mongoose from 'mongoose';
import { initializeAssessmentIndexes } from './assessmentIndexes.js';
import { validateAssessmentRateLimitConfiguration } from '../middleware/assessmentRateLimit.js';
import { validateRuntimeConfiguration } from './runtimeConfig.js';

export const connectDatabase = async () => {
  validateRuntimeConfiguration();
  validateAssessmentRateLimitConfiguration();
  const connection = await mongoose.connect(process.env.MONGODB_URI);
  await initializeAssessmentIndexes();
  console.log(`MongoDB connected: ${connection.connection.host}`);
};
