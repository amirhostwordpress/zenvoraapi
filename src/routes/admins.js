'use strict';

/**
 * Admin management routes (super-admin only)
 *
 *   GET    /api/admins          list all admins
 *   POST   /api/admins          create a new admin
 *   PUT    /api/admins/:id      update name / role / active status
 *   PATCH  /api/admins/:id/password  change password
 *   DELETE /api/admins/:id      deactivate
 */

const router  = require('express').Router();
const bcrypt  = require('bcryptjs');
const { body, param, validationResult } = require('express-validator');
const { pool }                    = require('../db/connection');
const { requireAuth, requireSuper } = require('../middleware/auth');

// All admin routes require authentication + super role
router.use(requireAuth, requireSuper);

function validate(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) { res.status(422).json({ success: false, errors: errors.array() }); return false; }
  return true;
}

// ── GET /api/admins ───────────────────────────────────────────────────────────
router.get('/', async (_req, res) => {
  const [rows] = await pool.query(
    'SELECT id, name, email, role, is_active, last_login_at, created_at FROM admins ORDER BY created_at',
  );
  res.json({ success: true, data: rows });
});

// ── POST /api/admins ──────────────────────────────────────────────────────────
router.post('/',
  body('name').notEmpty().trim(),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('role').optional().isIn(['super', 'editor']),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { name, email, password, role = 'editor' } = req.body;
    const hash = await bcrypt.hash(password, 12);
    try {
      const [result] = await pool.query(
        'INSERT INTO admins (name, email, password_hash, role) VALUES (?,?,?,?)',
        [name, email, hash, role],
      );
      res.status(201).json({ success: true, data: { id: result.insertId, email, role } });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, error: 'Email already exists.' });
      throw err;
    }
  },
);

// ── PUT /api/admins/:id ───────────────────────────────────────────────────────
router.put('/:id',
  param('id').isInt({ min: 1 }).toInt(),
  body('role').optional().isIn(['super', 'editor']),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { name, role, is_active } = req.body;
    await pool.query(
      `UPDATE admins SET
         name      = COALESCE(?, name),
         role      = COALESCE(?, role),
         is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [name, role, is_active != null ? (is_active ? 1 : 0) : null, req.params.id],
    );
    res.json({ success: true, message: 'Admin updated.' });
  },
);

// ── PATCH /api/admins/:id/password ────────────────────────────────────────────
router.patch('/:id/password',
  param('id').isInt({ min: 1 }).toInt(),
  body('password').isLength({ min: 8 }),
  async (req, res) => {
    if (!validate(req, res)) return;
    const hash = await bcrypt.hash(req.body.password, 12);
    await pool.query('UPDATE admins SET password_hash = ? WHERE id = ?', [hash, req.params.id]);
    res.json({ success: true, message: 'Password changed.' });
  },
);

// ── DELETE /api/admins/:id ────────────────────────────────────────────────────
router.delete('/:id',
  param('id').isInt({ min: 1 }).toInt(),
  async (req, res) => {
    if (req.params.id === req.admin.id) {
      return res.status(400).json({ success: false, error: 'You cannot deactivate your own account.' });
    }
    await pool.query('UPDATE admins SET is_active = 0 WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Admin deactivated.' });
  },
);

module.exports = router;
