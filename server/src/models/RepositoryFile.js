const mongoose = require('mongoose');

/**
 * RepositoryFile model storing normalized metadata and AST summary counts
 * for a file inside an analyzed repository.
 *
 * Source code contents are NOT stored in this collection.
 */
const repositoryFileSchema = new mongoose.Schema(
  {
    repository: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Repository',
      required: [true, 'Repository reference is required'],
      index: true,
    },
    path: {
      type: String,
      required: [true, 'File path is required'],
      trim: true,
      maxlength: [1000, 'File path cannot exceed 1000 characters'],
    },
    name: {
      type: String,
      required: [true, 'File name is required'],
      trim: true,
      maxlength: [255, 'File name cannot exceed 255 characters'],
    },
    directory: {
      type: String,
      default: '',
      trim: true,
      maxlength: [1000, 'Directory path cannot exceed 1000 characters'],
    },
    extension: {
      type: String,
      default: '',
      lowercase: true,
      trim: true,
      maxlength: [32, 'Extension cannot exceed 32 characters'],
    },
    language: {
      type: String,
      default: 'other',
      trim: true,
      maxlength: [40, 'Language cannot exceed 40 characters'],
    },
    sizeBytes: {
      type: Number,
      required: [true, 'File size is required'],
      min: [0, 'File size cannot be negative'],
    },
    isSupported: {
      type: Boolean,
      default: false,
    },
    parseStatus: {
      type: String,
      enum: {
        values: ['parsed', 'skipped', 'failed'],
        message: 'Invalid parse status',
      },
      default: 'skipped',
    },
    parseError: {
      type: String,
      default: null,
      maxlength: [500, 'Parse error message cannot exceed 500 characters'],
    },
    importCount: {
      type: Number,
      default: 0,
      min: [0, 'Import count cannot be negative'],
    },
    exportCount: {
      type: Number,
      default: 0,
      min: [0, 'Export count cannot be negative'],
    },
    exports: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate file paths within the same repository
repositoryFileSchema.index({ repository: 1, path: 1 }, { unique: true });
// Supports fast extension filtering in the Repository Explorer
repositoryFileSchema.index({ repository: 1, extension: 1 });

repositoryFileSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const RepositoryFile = mongoose.model('RepositoryFile', repositoryFileSchema);

module.exports = RepositoryFile;
