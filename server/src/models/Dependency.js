const mongoose = require('mongoose');

/**
 * Dependency model representing a single import/require/re-export relationship
 * detected inside a repository source file.
 *
 * - `internal`: resolved to another RepositoryFile (`targetFile` populated)
 * - `external`: bare npm/Node package specifier (`targetFile` is null)
 * - `unresolved`: relative import that could not be matched (`targetFile` is null)
 */
const dependencySchema = new mongoose.Schema(
  {
    repository: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Repository',
      required: [true, 'Repository reference is required'],
      index: true,
    },
    sourceFile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RepositoryFile',
      required: [true, 'Source file reference is required'],
      index: true,
    },
    targetFile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RepositoryFile',
      default: null,
      index: true,
    },
    importSource: {
      type: String,
      required: [true, 'Import source string is required'],
      trim: true,
      maxlength: [500, 'Import source cannot exceed 500 characters'],
    },
    dependencyType: {
      type: String,
      enum: {
        values: ['internal', 'external', 'unresolved'],
        message: 'Dependency type must be internal, external, or unresolved',
      },
      required: [true, 'Dependency type is required'],
    },
    kind: {
      type: String,
      enum: {
        values: ['import', 'export-from', 'require', 'dynamic-import'],
        message: 'Invalid dependency kind',
      },
      default: 'import',
    },
    importedNames: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Fast queries for graph building, dependency filtering, and incoming/outgoing lookups
dependencySchema.index({ repository: 1, dependencyType: 1 });
dependencySchema.index({ repository: 1, sourceFile: 1 });
dependencySchema.index({ repository: 1, targetFile: 1 });

// Prevent duplicate identical edges between the same source file and import specifier
dependencySchema.index(
  { repository: 1, sourceFile: 1, importSource: 1, dependencyType: 1 },
  { unique: true }
);

dependencySchema.pre('validate', function validateTargetForInternal(next) {
  if (this.dependencyType === 'internal' && !this.targetFile) {
    this.invalidate('targetFile', 'Internal dependencies must reference a targetFile.');
  }
  next();
});

dependencySchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Dependency = mongoose.model('Dependency', dependencySchema);

module.exports = Dependency;
