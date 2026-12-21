const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const { createNoteSchema, updateNoteSchema } = require('../utils/noteSchemas');
const {
  createNote,
  listNotes,
  getNoteById,
  updateNote,
  deleteNote,
} = require('../controllers/noteController');

const router = express.Router();

// Every note endpoint requires authentication; controllers also verify repo & note ownership
router.use(requireAuth);

router.post('/:id/notes', validateBody(createNoteSchema), createNote);
router.get('/:id/notes', listNotes);
router.get('/:id/notes/:noteId', getNoteById);
router.patch('/:id/notes/:noteId', validateBody(updateNoteSchema), updateNote);
router.delete('/:id/notes/:noteId', deleteNote);

module.exports = router;
