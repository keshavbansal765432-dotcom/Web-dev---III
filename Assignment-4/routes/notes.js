const express = require('express');
const mongoose = require('mongoose');
const Note = require('../models/Note');
const { authenticate, authorize } = require('../middleware/auth');
const appEvents = require('../events/appEvents');

const router = express.Router();
router.use(authenticate);

const validId = (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note id' });
  }
  next();
};

// GET /api/notes/all  (admin only - RBAC demo). Declared before /:id.
router.get('/all', authorize('admin'), async (req, res) => {
  const notes = await Note.find().sort({ createdAt: 1 });
  res.json(notes);
});

// POST /api/notes
router.post('/', async (req, res) => {
  try {
    const { title, content } = req.body || {};
    if (!title || !content) {
      return res.status(400).json({ message: 'title and content are required' });
    }
    const note = await Note.create({ title, content, owner: req.user.id });
    appEvents.emit('note:created', note, req.user);
    res.status(201).json(note);
  } catch (err) {
    console.error('[notes:create]', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/notes  (only the logged-in user's notes)
router.get('/', async (req, res) => {
  const notes = await Note.find({ owner: req.user.id }).sort({ createdAt: 1 });
  res.json(notes);
});

// GET /api/notes/:id
router.get('/:id', validId, async (req, res) => {
  const note = await Note.findOne({ _id: req.params.id, owner: req.user.id });
  if (!note) return res.status(404).json({ message: 'Note not found' });
  res.json(note);
});

// PUT /api/notes/:id
router.put('/:id', validId, async (req, res) => {
  const { title, content } = req.body || {};
  if (title === undefined && content === undefined) {
    return res.status(400).json({ message: 'Provide title and/or content to update' });
  }
  const update = {};
  if (title !== undefined) update.title = title;
  if (content !== undefined) update.content = content;

  const note = await Note.findOneAndUpdate(
    { _id: req.params.id, owner: req.user.id },
    update,
    { new: true, runValidators: true }
  );
  if (!note) return res.status(404).json({ message: 'Note not found' });
  appEvents.emit('note:updated', note, req.user);
  res.json(note);
});

// DELETE /api/notes/:id
router.delete('/:id', validId, async (req, res) => {
  const note = await Note.findOneAndDelete({ _id: req.params.id, owner: req.user.id });
  if (!note) return res.status(404).json({ message: 'Note not found' });
  appEvents.emit('note:deleted', note._id, req.user);
  res.json({ message: 'Note deleted' });
});

module.exports = router;
