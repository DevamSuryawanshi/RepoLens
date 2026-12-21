const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const repositoryRoutes = require('./routes/repositoryRoutes');
const repositoryAnalysisRoutes = require('./routes/repositoryAnalysisRoutes');
const noteRoutes = require('./routes/noteRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

// Security HTTP headers
app.use(helmet());

// Allow requests only from our configured frontend origin
app.use(
  cors({
    origin: env.clientOrigin,
    credentials: false, // Using Authorization: Bearer header, not cookies
  })
);

// Body parsers with sensible limits to prevent oversized JSON payloads
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Health check endpoint (works even before DB routes are added)
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'RepoLens API is running',
    data: {
      service: 'repolens-server',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
    },
  });
});

// Feature routes
app.use('/api/auth', authRoutes);
app.use('/api/repositories', repositoryRoutes);
app.use('/api/repositories', repositoryAnalysisRoutes);
app.use('/api/repositories', noteRoutes);
app.use('/api/analytics', analyticsRoutes);

// Error handling must be registered last
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
