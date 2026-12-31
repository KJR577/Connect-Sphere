const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const { User } = require('../models');
const { auth } = require('../middleware/auth');

const sign = (u) => jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const pub = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, avatar: u.avatar, org: u.org, phone: u.phone, complete: !!(u.name && u.org && u.phone) });
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!name?.trim() || !emailRe.test(email || '') || (password || '').length < 6)
      return res.status(400).json({ message: 'Enter a name, a valid email and a password of 6+ characters' });
    if (await User.findOne({ email: email.toLowerCase() }))
      return res.status(409).json({ message: 'This email is already registered' });
    const user = await User.create({ name: name.trim(), email, password: await bcrypt.hash(password, 10) });
    res.status(201).json({ token: sign(user), user: pub(user) });
  } catch (e) { next(e); }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: String(email || '').toLowerCase() });
    if (!user || !(await bcrypt.compare(password || '', user.password)))
      return res.status(401).json({ message: 'Invalid email or password' });
    if (user.suspended) return res.status(403).json({ message: 'Account suspended' });
    res.json({ token: sign(user), user: pub(user) });
  } catch (e) { next(e); }
});

router.get('/me', auth, (req, res) => res.json({ user: pub(req.user) }));

router.put('/me', auth, async (req, res, next) => {
  try {
    const { name, currentPassword, newPassword } = req.body;
    if (name?.trim()) req.user.name = name.trim();
    for (const k of ['org', 'phone']) if (typeof req.body[k] === 'string') req.user[k] = req.body[k].trim();
    const { avatar } = req.body;
    if (typeof avatar === 'string' && (!avatar || (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(avatar) && avatar.length < 60000))) req.user.avatar = avatar;
    if (newPassword) {
      if (newPassword.length < 6) return res.status(400).json({ message: 'New password must be 6+ characters' });
      if (!(await bcrypt.compare(currentPassword || '', req.user.password)))
        return res.status(400).json({ message: 'Current password is incorrect' });
      req.user.password = await bcrypt.hash(newPassword, 10);
    }
    await req.user.save();
    res.json({ user: pub(req.user) });
  } catch (e) { next(e); }
});

router.post('/google', async (req, res, next) => {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) return res.status(501).json({ message: 'Google sign-in is not configured' });
    const ticket = await new OAuth2Client(clientId).verifyIdToken({ idToken: req.body.credential, audience: clientId }).catch(() => null);
    const g = ticket?.getPayload();
    if (!g?.email_verified) return res.status(401).json({ message: 'Google sign-in failed' });
    const email = g.email.toLowerCase();
    const user = (await User.findOne({ email }))
      || (await User.create({ name: (g.name || email).slice(0, 80), email, password: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10) }));
    if (user.suspended) return res.status(403).json({ message: 'Account suspended' });
    res.json({ token: sign(user), user: pub(user) });
  } catch (e) { next(e); }
});

module.exports = router;
