const mongoose = require('mongoose');

/**
 * Note model storing technical observations attached to a specific repository
 * and owned strictly by a single authenticated User.
 */
const noteSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Note owner is required'],
      index: true,
    },
    repository: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Repository',
      required: [true, 'Repository reference is required'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Note title is required'],
      trim: true,
      minlength: [2, 'Note title must be at least 2 characters'],
      maxlength: [120, 'Note title cannot exceed 120 characters'],
    },
    content: {
      type: String,
      required: [true, 'Note content is required'],
      trim: true,
      minlength: [1, 'Note content is required'],
      maxlength: [5000, 'Note content cannot exceed 5000 characters'],
    },
  },
  {
    timestamps: true,
  }
);

// Fast per-user, per-repository note listing sorted by most recently updated
noteSchema.index({ repository: 1, user: 1, updatedAt: -1 });

noteSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Note = mongoose.model('Note', noteSchema);

module.exports = Note;
