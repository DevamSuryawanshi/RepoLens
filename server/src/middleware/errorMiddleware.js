const env = require('../config/env');
const ApiError = require('../utils/ApiError');

/**
 * Catch-all middleware for unmatched routes (404).
 */
const notFoundHandler = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

/**
 * Centralized Express error handler.
 * Always returns a consistent JSON structure:
 * { success: false, message, details? }
 */
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, _req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details || null;

  // Handle invalid MongoDB ObjectId formats cleanly
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid identifier format for field "${err.path}"`;
  }

  // Handle Mongoose duplicate key errors (e.g. duplicate email)
  if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyPattern || {});
    message = `Duplicate value for ${fields.join(', ') || 'unique field'}`;
  }

  // Handle Mongoose validation errors
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Database validation failed';
    details = Object.values(err.errors).map((e) => e.message);
  }

  if (statusCode === 500 && env.nodeEnv === 'production') {
    message = 'Internal server error';
    details = null;
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(details ? { details } : {}),
    ...(env.nodeEnv !== 'production' && statusCode === 500 ? { stack: err.stack } : {}),
  });
};

module.exports = { notFoundHandler, errorHandler };
