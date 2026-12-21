const { z } = require('zod');

/**
 * Zod schemas for repository endpoints.
 */
const uploadRepositorySchema = z.object({
  name: z
    .string({ required_error: 'Repository name is required' })
    .trim()
    .min(2, 'Repository name must be at least 2 characters')
    .max(100, 'Repository name cannot exceed 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description cannot exceed 500 characters')
    .optional()
    .default(''),
});

module.exports = { uploadRepositorySchema };
