const jwt = require('jsonwebtoken');
const { User } = require('../models');

async function verify(token) {
  const { id } = jwt.verify(token, process.env.JWT_SECRET);
  const user = await User.findById(id);
  if (!user || user.suspended) throw new Error('Unauthorized');
  return user;
}

async function auth(req, res, next) {
  try {
    req.user = await verify((req.headers.authorization || '').replace('Bearer ', ''));
    next();
  } catch {
    res.status(401).json({ message: 'Please log in again' });
  }
}

module.exports = { verify, auth };
