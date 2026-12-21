const { z } = require('zod');

const createNoteSchema = z.object({
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(2, 'Title must be at least 2 characters')
    .max(120, 'Title cannot exceed 120 characters'),
  content: z
    .string({ required_error: 'Content is required' })
    .trim()
    .min(1, 'Content is required')
    .max(5000, 'Content cannot exceed 5000 characters'),
});

const updateNoteSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Title must be at least 2 characters')
      .max(120, 'Title cannot exceed 120 characters')
      .optional(),
    content: z
      .string()
      .trim()
      .min(1, 'Content cannot be empty')
      .max(5000, 'Content cannot exceed 5000 characters')
      .optional(),
  })
  .refine((data) => data.title !== undefined || data.content !== undefined, {
    message: 'Provide at least a title or content to update.',
  });

module.exports = { createNoteSchema, updateNoteSchema };
