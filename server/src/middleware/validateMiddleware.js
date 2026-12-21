const ApiError = require('../utils/ApiError');

/**
 * Reusable Express middleware factory for validating req.body with Zod.
 * Replaces req.body with the validated, sanitized data so unexpected
 * extra fields (mass-assignment attacks) are stripped automatically.
 */
const validateBody = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.body);

  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    return next(new ApiError(400, 'Validation failed', details));
  }

  req.body = result.data;
  return next();
};

module.exports = { validateBody };
