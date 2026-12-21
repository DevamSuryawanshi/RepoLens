const mongoose = require('mongoose');
const Note = require('../models/Note');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getRepositoryByOwner } = require('../services/repositoryService');

const serializeDoc = (doc) => (doc && typeof doc.toJSON === 'function' ? doc.toJSON() : doc);

const ensureValidNoteId = (noteId) => {
  if (!mongoose.isValidObjectId(noteId)) {
    throw new ApiError(400, 'Invalid note ID format.');
  }
};

/**
 * POST /api/repositories/:id/notes
 */
const createNote = asyncHandler(async (req, res) => {
  const repository = await getRepositoryByOwner(req.user._id, req.params.id);

  const note = await Note.create({
    user: req.user._id,
    repository: repository._id,
    title: req.body.title,
    content: req.body.content,
  });

  res.status(201).json({
    success: true,
    message: 'Note created successfully.',
    data: {
      note: serializeDoc(note),
    },
  });
});

/**
 * GET /api/repositories/:id/notes
 */
const listNotes = asyncHandler(async (req, res) => {
  const repository = await getRepositoryByOwner(req.user._id, req.params.id);

  const notes = await Note.find({
    repository: repository._id,
    user: req.user._id,
  }).sort({ updatedAt: -1 });

  res.status(200).json({
    success: true,
    data: {
      notes: notes.map(serializeDoc),
    },
  });
});

/**
 * GET /api/repositories/:id/notes/:noteId
 */
const getNoteById = asyncHandler(async (req, res) => {
  const repository = await getRepositoryByOwner(req.user._id, req.params.id);
  ensureValidNoteId(req.params.noteId);

  const note = await Note.findOne({
    _id: req.params.noteId,
    repository: repository._id,
    user: req.user._id,
  });

  if (!note) {
    throw new ApiError(404, 'Note not found.');
  }

  res.status(200).json({
    success: true,
    data: {
      note: serializeDoc(note),
    },
  });
});

/**
 * PATCH /api/repositories/:id/notes/:noteId
 */
const updateNote = asyncHandler(async (req, res) => {
  const repository = await getRepositoryByOwner(req.user._id, req.params.id);
  ensureValidNoteId(req.params.noteId);

  const updates = {};
  if (req.body.title !== undefined) updates.title = req.body.title;
  if (req.body.content !== undefined) updates.content = req.body.content;

  const updated = await Note.findOneAndUpdate(
    {
      _id: req.params.noteId,
      repository: repository._id,
      user: req.user._id,
    },
    updates,
    { new: true, runValidators: true }
  );

  if (!updated) {
    throw new ApiError(404, 'Note not found.');
  }

  res.status(200).json({
    success: true,
    message: 'Note updated successfully.',
    data: {
      note: serializeDoc(updated),
    },
  });
});

/**
 * DELETE /api/repositories/:id/notes/:noteId
 */
const deleteNote = asyncHandler(async (req, res) => {
  const repository = await getRepositoryByOwner(req.user._id, req.params.id);
  ensureValidNoteId(req.params.noteId);

  const deleted = await Note.findOneAndDelete({
    _id: req.params.noteId,
    repository: repository._id,
    user: req.user._id,
  });

  if (!deleted) {
    throw new ApiError(404, 'Note not found.');
  }

  res.status(200).json({
    success: true,
    message: 'Note deleted successfully.',
    data: {
      id: deleted._id,
    },
  });
});

module.exports = {
  createNote,
  listNotes,
  getNoteById,
  updateNote,
  deleteNote,
};
