import 'dotenv/config';
import mongoose from 'mongoose';
import { initializeAssessmentIndexes } from '../config/assessmentIndexes.js';

if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI must be configured before initializing assessment indexes.');
await mongoose.connect(process.env.MONGODB_URI);
try {
  await initializeAssessmentIndexes();
  console.info('Assessment indexes created and verified.');
} finally {
  await mongoose.disconnect();
}
