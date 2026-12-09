import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import { connectDatabase } from './config/db.js';
import { createAggregationRecoveryWorker } from './services/aggregationRecoveryWorker.js';

import authRoutes from './routes/authRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import researchPaperRoutes from './routes/researchPaperRoutes.js';
import feasibilityRoutes from './routes/feasibilityRoutes.js';
import roadmapRoutes from './routes/roadmapRoutes.js';
import weeklyPlanningRoutes from './routes/weeklyPlanningRoutes.js';
import skillGapRoutes from './routes/skillGapRoutes.js';
import roleRecommendationRoutes from './routes/roleRecommendationRoutes.js';
import teamMatchingRoutes from './routes/teamMatchingRoutes.js';
import assessmentRoutes from './routes/assessmentRoutes.js';

import {
  errorHandler,
  notFound
} from './middleware/errorMiddleware.js';

import {
  logGeminiConfiguration
} from './services/geminiClient.js';

const app = express();

const configuredClient =
  process.env.CLIENT_URL || 'http://localhost:5173';

app.use(cors({
  origin: (origin, callback) => {
    // Development allows a device on the same local network.
    // Production only allows CLIENT_URL.

    if (
      !origin ||
      origin === configuredClient ||
      process.env.NODE_ENV !== 'production'
    ) {
      return callback(null, true);
    }

    return callback(
      new Error('Origin is not allowed by CORS.')
    );
  },

  credentials: true
}));

app.use(express.json({ limit: '100kb' }));

app.use(cookieParser());

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'API is healthy.'
  });
});

// Existing routes
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/roadmap', roadmapRoutes);

// New Weekly Planning route
app.use('/api/weekly-plans', weeklyPlanningRoutes);
app.use('/api/skill-gap', skillGapRoutes);

app.use('/api/research-papers', researchPaperRoutes);
app.use('/api/feasibility-analyses', feasibilityRoutes);
app.use('/api/role-recommendations', roleRecommendationRoutes);
app.use('/api/team-matching', teamMatchingRoutes);
app.use('/api/assessments', assessmentRoutes);
// Error handling
app.use(notFound);
app.use(errorHandler);

// Connect database and start server
connectDatabase()
  .then(() => {
    const aggregationWorker = createAggregationRecoveryWorker();
    aggregationWorker.start();
    const server = app.listen(
      process.env.PORT || 5000,
      () => {
        console.log(
          `Server listening on port ${process.env.PORT || 5000}`
        );

        logGeminiConfiguration();
      }
    );
    const shutdown = async () => {
      await aggregationWorker.stop();
      server.close(() => process.exit(0));
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
  })
  .catch((error) => {
    console.error(
      'Database connection failed:',
      error.message
    );

    process.exit(1);
  });
