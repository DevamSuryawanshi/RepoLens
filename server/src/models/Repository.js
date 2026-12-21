const mongoose = require('mongoose');

const repositoryStatsSchema = new mongoose.Schema(
  {
    totalFiles: { type: Number, default: 0, min: 0 },
    totalFolders: { type: Number, default: 0, min: 0 },
    supportedFiles: { type: Number, default: 0, min: 0 },
    skippedFiles: { type: Number, default: 0, min: 0 },
    ignoredEntries: { type: Number, default: 0, min: 0 },
    excludedSensitiveFiles: { type: Number, default: 0, min: 0 },
    totalSizeBytes: { type: Number, default: 0, min: 0 },
    // Reserved for Milestone 4 AST dependency analysis
    totalDependencies: { type: Number, default: 0, min: 0 },
    internalDependencies: { type: Number, default: 0, min: 0 },
    externalDependencies: { type: Number, default: 0, min: 0 },
    unresolvedDependencies: { type: Number, default: 0, min: 0 },
    parseErrors: { type: Number, default: 0, min: 0 },
    isolatedFiles: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

/**
 * Repository model storing metadata and analysis statistics for an uploaded ZIP.
 * Every repository is strictly owned by a single User (`owner`).
 */
const repositorySchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Repository owner is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Repository name is required'],
      trim: true,
      minlength: [2, 'Repository name must be at least 2 characters'],
      maxlength: [100, 'Repository name cannot exceed 100 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    // Display name only — NEVER used as a filesystem path
    originalFileName: {
      type: String,
      required: [true, 'Original file name is required'],
      trim: true,
      maxlength: [255, 'Original file name cannot exceed 255 characters'],
    },
    archiveSizeBytes: {
      type: Number,
      required: [true, 'Archive size is required'],
      min: [1, 'Archive size must be greater than 0'],
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'analyzing', 'completed', 'failed'],
        message: 'Invalid repository analysis status',
      },
      default: 'pending',
    },
    errorMessage: {
      type: String,
      default: null,
      maxlength: [500, 'Error message cannot exceed 500 characters'],
    },
    stats: {
      type: repositoryStatsSchema,
      default: () => ({}),
    },
    analyzedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Supports fast per-user listing sorted newest first
repositorySchema.index({ owner: 1, createdAt: -1 });
repositorySchema.index({ owner: 1, _id: 1 });

repositorySchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Repository = mongoose.model('Repository', repositorySchema);

module.exports = Repository;
