const app = require('./app');
const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');

const startServer = async () => {
  try {
    if (!env.jwtSecret) {
      throw new Error(
        'JWT_SECRET is missing. Copy server/.env.example to server/.env and generate a strong secret.'
      );
    }

    // Connect to MongoDB Atlas before accepting HTTP traffic
    await connectDB();

    const server = app.listen(env.port, () => {
      console.log(`[RepoLens] Server running on http://localhost:${env.port} (${env.nodeEnv})`);
    });

    server.on('error', (err) => {
      console.error('[RepoLens] Server failed to start:', err.message);
      process.exit(1);
    });

    // Cleanly close HTTP server and DB connection on Ctrl+C / termination
    const shutdown = async (signal) => {
      console.log(`\n[RepoLens] Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('[RepoLens] Startup failed:', err.message);
    process.exit(1);
  }
};

startServer();
