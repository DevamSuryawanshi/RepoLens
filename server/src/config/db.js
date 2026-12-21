const mongoose = require('mongoose');
const env = require('./env');

/**
 * Connects to MongoDB Atlas using Mongoose.
 * Fails fast if MONGODB_URI is missing so the server never starts
 * in a broken half-running state without a database.
 */
const connectDB = async () => {
  if (!env.mongodbUri) {
    throw new Error(
      'MONGODB_URI is missing. Copy server/.env.example to server/.env and add your MongoDB Atlas connection string.'
    );
  }

  // Prevent unknown query filter keys from silently passing through
  mongoose.set('strictQuery', true);

  mongoose.connection.on('disconnected', () => {
    console.warn('[RepoLens] MongoDB disconnected');
  });

  mongoose.connection.on('error', (err) => {
    console.error('[RepoLens] MongoDB runtime error:', err.message);
  });

  const conn = await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 10000, // Fail quickly with a clear error if Atlas is unreachable
  });

  console.log(`[RepoLens] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
};

const disconnectDB = async () => {
  await mongoose.disconnect();
};

module.exports = { connectDB, disconnectDB };
