'use strict';

require('dotenv').config();
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET;

/**
 * Express middleware — verifies the Bearer JWT in the Authorization header.
 * Attaches `req.admin = { id, email, role }` on success.
 */
function requireAuth(req, res, next) {
  const header = req.headers['authorization'];
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'No token provided.' });
  }

  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, SECRET);
    req.admin = { id: payload.sub, email: payload.email, role: payload.role };
    next();
  } catch (err) {
    const msg = err.name === 'TokenExpiredError' ? 'Token expired.' : 'Invalid token.';
    return res.status(401).json({ success: false, error: msg });
  }
}

/** Restrict to super-admins only. Must come after requireAuth. */
function requireSuper(req, res, next) {
  if (req.admin?.role !== 'super') {
    return res.status(403).json({ success: false, error: 'Insufficient privileges.' });
  }
  next();
}

module.exports = { requireAuth, requireSuper };
