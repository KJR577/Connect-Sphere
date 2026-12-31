const router = require('express').Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { Meeting, Message } = require('../models');
const { auth } = require('../middleware/auth');

const CH = 'abcdefghijkmnpqrstuvwxyz23456789';
const part = (n) => Array.from({ length: n }, () => CH[crypto.randomInt(CH.length)]).join('');
const genId = () => `${part(3)}-${part(4)}-${part(3)}`;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const view = (m) => ({
  meetingId: m.meetingId, title: m.title, status: m.status, hasPassword: m.hasPassword, requireCamera: m.requireCamera,
  scheduledFor: m.scheduledFor, startedAt: m.startedAt, endedAt: m.endedAt, createdAt: m.createdAt,
  host: m.host?._id || m.host, hostName: m.host?.name,
});

router.use(auth);

router.post('/', async (req, res, next) => {
  try {
    const { title, password, scheduledFor } = req.body;
    if (!title?.trim()) return res.status(400).json({ message: 'Meeting title is required' });
    let when;
    if (scheduledFor) {
      when = new Date(scheduledFor);
      if (isNaN(when)) return res.status(400).json({ message: 'Invalid date' });
    }
    const m = await Meeting.create({
      meetingId: genId(), title: title.trim(), host: req.user._id, scheduledFor: when,
      hasPassword: !!password, passwordHash: password ? await bcrypt.hash(password, 10) : '',
    });
    res.status(201).json(view(m));
  } catch (e) { next(e); }
});

router.get('/', async (req, res, next) => {
  try {
    const q = req.query.attended ? { 'participants.user': req.user._id } : { $or: [{ host: req.user._id }, { 'participants.user': req.user._id }] };
    if (req.query.q) q.title = new RegExp(esc(String(req.query.q).slice(0, 50)), 'i');
    const list = await Meeting.find(q).sort('-createdAt').limit(50).populate('host', 'name');
    res.json(list.map(view));
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const m = await Meeting.findOne({ meetingId: req.params.id }).populate('host', 'name');
    if (!m) return res.status(404).json({ message: 'Meeting not found' });
    if (m.status === 'ended') return res.status(410).json({ message: 'This meeting has ended' });
    res.json(view(m));
  } catch (e) { next(e); }
});

router.post('/:id/end', async (req, res, next) => {
  try {
    const m = await Meeting.findOne({ meetingId: req.params.id });
    if (!m) return res.status(404).json({ message: 'Meeting not found' });
    if (String(m.host) !== String(req.user._id)) return res.status(403).json({ message: 'Only the host can end the meeting' });
    m.status = 'ended'; m.endedAt = new Date(); await m.save();
    req.app.get('io').to(m.meetingId).emit('meeting-ended');
    res.json(view(m));
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const m = await Meeting.findOne({ meetingId: req.params.id });
    if (!m) return res.status(404).json({ message: 'Meeting not found' });
    if (String(m.host) !== String(req.user._id)) return res.status(403).json({ message: 'Only the host can delete the meeting' });
    await Promise.all([m.deleteOne(), Message.deleteMany({ meetingId: m.meetingId })]);
    req.app.get('io').to(m.meetingId).emit('meeting-ended');
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
