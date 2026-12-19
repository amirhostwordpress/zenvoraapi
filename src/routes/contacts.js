'use strict';

/**
 * Contact / Enquiry routes
 *
 * Public
 *   POST /api/contacts        submit a new enquiry
 *
 * Admin (protected)
 *   GET    /api/contacts              list all (filterable by status)
 *   GET    /api/contacts/:id          single enquiry
 *   PATCH  /api/contacts/:id/status   update status
 *   DELETE /api/contacts/:id          hard-delete
 */

const router = require('express').Router();
const { body, query, param, validationResult } = require('express-validator');
const { pool }        = require('../db/connection');
const { requireAuth } = require('../middleware/auth');
const asyncHandler    = require('../utils/asyncHandler');

function validate(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) { res.status(422).json({ success: false, errors: errors.array() }); return false; }
  return true;
}

// ── POST /api/contacts ────────────────────────────────────────────────────────
router.post('/',
  body('name').notEmpty().trim().escape(),
  body('message').notEmpty().trim().escape(),
  body('email').optional({ checkFalsy: true }).isEmail().normalizeEmail(),
  body('phone').optional({ checkFalsy: true }).isString().trim(),
  body('subject').optional({ checkFalsy: true }).isString().trim(),
  body('gem_name').optional({ checkFalsy: true }).isString().trim(),
  asyncHandler(async (req, res) => {
    if (!validate(req, res)) return;
    const { name, email = null, phone = null, subject = null,
            message, gem_name = null } = req.body;
    const ip = req.ip || req.socket?.remoteAddress || null;

    const [result] = await pool.query(
      `INSERT INTO contacts (name, email, phone, subject, message, gem_name, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, email, phone, subject, message, gem_name, ip],
    );

    res.status(201).json({
      success: true,
      message: 'Enquiry received. We will be in touch shortly.',
      data:    { id: result.insertId },
    });
  }),
);

// ── GET /api/contacts (admin) ─────────────────────────────────────────────────
router.get('/',
  requireAuth,
  query('status').optional().isIn(['new', 'read', 'replied', 'closed']),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  asyncHandler(async (req, res) => {
    if (!validate(req, res)) return;
    const { status, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    let where = '1=1';
    const params = [];
    if (status) { where += ' AND status = ?'; params.push(status); }

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM contacts WHERE ${where}`, params);
    const [rows] = await pool.query(
      `SELECT id, name, email, phone, subject, gem_name, status, created_at
       FROM contacts WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({
      success: true,
      data:    rows,
      meta:    { total, page, limit, pages: Math.ceil(total / limit) },
    });
  }),
);

// ── GET /api/contacts/:id (admin) ─────────────────────────────────────────────
router.get('/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  asyncHandler(async (req, res) => {
    const [[row]] = await pool.query('SELECT * FROM contacts WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ success: false, error: 'Enquiry not found.' });

    if (row.status === 'new') {
      await pool.query("UPDATE contacts SET status = 'read' WHERE id = ?", [req.params.id]);
      row.status = 'read';
    }
    res.json({ success: true, data: row });
  }),
);

// ── PATCH /api/contacts/:id/status (admin) ────────────────────────────────────
router.patch('/:id/status',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  body('status').isIn(['new', 'read', 'replied', 'closed']),
  asyncHandler(async (req, res) => {
    if (!validate(req, res)) return;
    await pool.query('UPDATE contacts SET status = ? WHERE id = ?', [req.body.status, req.params.id]);
    res.json({ success: true, message: 'Status updated.' });
  }),
);

// ── DELETE /api/contacts/:id (admin) ──────────────────────────────────────────
router.delete('/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  asyncHandler(async (req, res) => {
    const [[row]] = await pool.query('SELECT id FROM contacts WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ success: false, error: 'Enquiry not found.' });
    await pool.query('DELETE FROM contacts WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Enquiry deleted.' });
  }),
);

module.exports = router;

// ── POST /api/contacts ────────────────────────────────────────────────────────
router.post('/',
  body('name').notEmpty().trim().escape(),
  body('message').notEmpty().trim().escape(),
  body('email').optional({ checkFalsy: true }).isEmail().normalizeEmail(),
  body('phone').optional({ checkFalsy: true }).isString().trim(),
  body('subject').optional({ checkFalsy: true }).isString().trim(),
  body('gem_name').optional({ checkFalsy: true }).isString().trim(),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { name, email = null, phone = null, subject = null,
            message, gem_name = null } = req.body;
    const ip = req.ip || req.socket?.remoteAddress || null;

    const [result] = await pool.query(
      `INSERT INTO contacts (name, email, phone, subject, message, gem_name, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, email, phone, subject, message, gem_name, ip],
    );

    res.status(201).json({
      success: true,
      message: 'Enquiry received. We will be in touch shortly.',
      data:    { id: result.insertId },
    });
  },
);

// ── GET /api/contacts (admin) ─────────────────────────────────────────────────
router.get('/',
  requireAuth,
  query('status').optional().isIn(['new', 'read', 'replied', 'closed']),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { status, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    let where = '1=1';
    const params = [];
    if (status) { where += ' AND status = ?'; params.push(status); }

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM contacts WHERE ${where}`, params);
    const [rows] = await pool.query(
      `SELECT id, name, email, phone, subject, gem_name, status, created_at
       FROM contacts WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({
      success: true,
      data:    rows,
      meta:    { total, page, limit, pages: Math.ceil(total / limit) },
    });
  },
);

// ── GET /api/contacts/:id (admin) ─────────────────────────────────────────────
router.get('/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  async (req, res) => {
    const [[row]] = await pool.query('SELECT * FROM contacts WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ success: false, error: 'Enquiry not found.' });

    // Auto-mark as read when first opened
    if (row.status === 'new') {
      await pool.query("UPDATE contacts SET status = 'read' WHERE id = ?", [req.params.id]);
      row.status = 'read';
    }
    res.json({ success: true, data: row });
  },
);

// ── PATCH /api/contacts/:id/status (admin) ────────────────────────────────────
router.patch('/:id/status',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  body('status').isIn(['new', 'read', 'replied', 'closed']),
  async (req, res) => {
    if (!validate(req, res)) return;
    await pool.query('UPDATE contacts SET status = ? WHERE id = ?', [req.body.status, req.params.id]);
    res.json({ success: true, message: 'Status updated.' });
  },
);

// ── DELETE /api/contacts/:id (admin) ──────────────────────────────────────────
router.delete('/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  async (req, res) => {
    const [[row]] = await pool.query('SELECT id FROM contacts WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ success: false, error: 'Enquiry not found.' });
    await pool.query('DELETE FROM contacts WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Enquiry deleted.' });
  },
);

module.exports = router;
