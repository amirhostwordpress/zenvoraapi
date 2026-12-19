'use strict';

/**
 * POST /api/auth/login      — admin login, returns access + refresh tokens
 * POST /api/auth/refresh    — exchange refresh token for new access token
 * POST /api/auth/logout     — revoke refresh token
 * GET  /api/auth/me         — return current admin profile
 */

require('dotenv').config();
const router  = require('express').Router();
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const crypto  = require('crypto');
const { body, validationResult } = require('express-validator');
const { pool }        = require('../db/connection');
const { requireAuth } = require('../middleware/auth');
const asyncHandler    = require('../utils/asyncHandler');

const JWT_SECRET         = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;
// Use 15m for access tokens in production; fall back to env override for dev convenience
const JWT_EXPIRES_IN = process.env.NODE_ENV === 'production'
  ? (process.env.JWT_EXPIRES_IN || '15m')
  : (process.env.JWT_EXPIRES_IN || '7d');

function signAccess(admin) {
  return jwt.sign(
    { sub: admin.id, email: admin.email, role: admin.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN },
  );
}

function signRefresh(admin) {
  return jwt.sign({ sub: admin.id }, JWT_REFRESH_SECRET, { expiresIn: '30d' });
}

// ── POST /api/auth/login ──────────────────────────────────────────────────────
router.post('/login',
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ success: false, errors: errors.array() });
    }

    const { email, password } = req.body;
    const [rows] = await pool.query(
      'SELECT id, name, email, password_hash, role, is_active FROM admins WHERE email = ?',
      [email],
    );
    const admin = rows[0];

    if (!admin || !admin.is_active) {
      return res.status(401).json({ success: false, error: 'Invalid credentials.' });
    }

    const match = await bcrypt.compare(password, admin.password_hash);
    if (!match) {
      return res.status(401).json({ success: false, error: 'Invalid credentials.' });
    }

    const accessToken  = signAccess(admin);
    const refreshToken = signRefresh(admin);

    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await pool.query(
      'INSERT INTO refresh_tokens (admin_id, token_hash, expires_at) VALUES (?, ?, ?)',
      [admin.id, tokenHash, expiresAt],
    );
    await pool.query('UPDATE admins SET last_login_at = NOW() WHERE id = ?', [admin.id]);

    res.json({
      success: true,
      data: {
        accessToken,
        refreshToken,
        admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role },
      },
    });
  }),
);

// ── POST /api/auth/refresh ────────────────────────────────────────────────────
router.post('/refresh', asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    return res.status(400).json({ success: false, error: 'Refresh token required.' });
  }

  let payload;
  try {
    payload = jwt.verify(refreshToken, JWT_REFRESH_SECRET);
  } catch {
    return res.status(401).json({ success: false, error: 'Invalid or expired refresh token.' });
  }

  const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const [rows] = await pool.query(
    'SELECT id FROM refresh_tokens WHERE admin_id = ? AND token_hash = ? AND expires_at > NOW()',
    [payload.sub, tokenHash],
  );
  if (!rows.length) {
    return res.status(401).json({ success: false, error: 'Refresh token not recognised.' });
  }

  const [admins] = await pool.query(
    'SELECT id, email, role, is_active FROM admins WHERE id = ?',
    [payload.sub],
  );
  const admin = admins[0];
  if (!admin || !admin.is_active) {
    return res.status(401).json({ success: false, error: 'Account inactive.' });
  }

  const newAccess  = signAccess(admin);
  const newRefresh = signRefresh(admin);
  const newHash    = crypto.createHash('sha256').update(newRefresh).digest('hex');
  const expiresAt  = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await pool.query('DELETE FROM refresh_tokens WHERE admin_id = ? AND token_hash = ?', [admin.id, tokenHash]);
  await pool.query(
    'INSERT INTO refresh_tokens (admin_id, token_hash, expires_at) VALUES (?, ?, ?)',
    [admin.id, newHash, expiresAt],
  );

  res.json({ success: true, data: { accessToken: newAccess, refreshToken: newRefresh } });
}));

// ── POST /api/auth/logout ─────────────────────────────────────────────────────
router.post('/logout', requireAuth, asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  if (refreshToken) {
    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    await pool.query('DELETE FROM refresh_tokens WHERE token_hash = ?', [tokenHash]);
  }
  res.json({ success: true, message: 'Logged out.' });
}));

// ── GET /api/auth/me ──────────────────────────────────────────────────────────
router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id, name, email, role, last_login_at, created_at FROM admins WHERE id = ?',
    [req.admin.id],
  );
  if (!rows.length) return res.status(404).json({ success: false, error: 'Admin not found.' });
  res.json({ success: true, data: rows[0] });
}));

module.exports = router;
