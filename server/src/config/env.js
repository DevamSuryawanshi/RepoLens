const dotenv = require('dotenv');

dotenv.config();

/**
 * Centralized environment configuration.
 * Reading process.env in one place prevents typos across files
 * and gives safe defaults for non-secret settings.
 */
const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  limits: {
    maxUploadSizeBytes: (Number(process.env.MAX_UPLOAD_SIZE_MB) || 25) * 1024 * 1024,
    maxExtractedSizeBytes: (Number(process.env.MAX_EXTRACTED_SIZE_MB) || 100) * 1024 * 1024,
    maxFileSizeBytes: (Number(process.env.MAX_FILE_SIZE_MB) || 2) * 1024 * 1024,
    maxEntryCount: Number(process.env.MAX_ENTRY_COUNT) || 5000,
  },
};

module.exports = env;
