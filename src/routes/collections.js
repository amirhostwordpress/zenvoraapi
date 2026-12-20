'use strict';

/**
 * Special Collections routes
 *
 * Public
 *   GET /api/collections
 *   GET /api/collections/:id
 *
 * Admin
 *   POST   /api/collections
 *   PUT    /api/collections/:id
 *   PATCH  /api/collections/:id/image
 *   DELETE /api/collections/:id
 */

const router = require('express').Router();
const { body, param, validationResult } = require('express-validator');
const { pool }        = require('../db/connection');
const { requireAuth } = require('../middleware/auth');
const { uploadImage, uploadVideo, handleMulterError } = require('../middleware/upload');
const { uploadFile, cleanupTemp } = require('../utils/ftp');

function validate(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) { res.status(422).json({ success: false, errors: errors.array() }); return false; }
  return true;
}

// ── GET /api/collections ──────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  const includeInactive = req.query.include_inactive === 'true';
  const [rows] = await pool.query(
    `SELECT id, title, description, image_url, video_url, sort_order, is_active
     FROM special_collections ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY sort_order`,
  );
  res.json({ success: true, data: rows });
});

// ── GET /api/collections/:id ──────────────────────────────────────────────────
router.get('/:id', param('id').isInt({ min: 1 }).toInt(), async (req, res) => {
  const [[row]] = await pool.query(
    'SELECT * FROM special_collections WHERE id = ? AND is_active = 1', [req.params.id],
  );
  if (!row) return res.status(404).json({ success: false, error: 'Collection not found.' });
  res.json({ success: true, data: row });
});

// ── POST /api/collections (admin) ─────────────────────────────────────────────
router.post('/',
  requireAuth,
  body('title').notEmpty().trim(),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { title, description = '', image_prompt = '', image_url = null, video_url = null, sort_order = 0 } = req.body;
    const [result] = await pool.query(
      'INSERT INTO special_collections (title, description, image_prompt, image_url, video_url, sort_order) VALUES (?,?,?,?,?,?)',
      [title, description, image_prompt, image_url, video_url, sort_order],
    );
    res.status(201).json({ success: true, data: { id: result.insertId } });
  },
);

// ── PUT /api/collections/:id (admin) ──────────────────────────────────────────
router.put('/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { title, description, image_prompt, image_url, video_url, sort_order, is_active } = req.body;
    await pool.query(
      `UPDATE special_collections SET
         title        = COALESCE(?, title),
         description  = COALESCE(?, description),
         image_prompt = COALESCE(?, image_prompt),
         image_url    = COALESCE(?, image_url),
         video_url    = COALESCE(?, video_url),
         sort_order   = COALESCE(?, sort_order),
         is_active    = COALESCE(?, is_active)
       WHERE id = ?`,
      [title, description, image_prompt, image_url, video_url, sort_order,
       is_active != null ? (is_active ? 1 : 0) : null, req.params.id],
    );
    res.json({ success: true, message: 'Collection updated.' });
  },
);

// ── PATCH /api/collections/:id/image (admin) ──────────────────────────────────
router.patch('/:id/image',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  uploadImage('image'),
  handleMulterError,
  async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: 'No image file provided.' });
    const id = req.params.id;
    const [[row]] = await pool.query('SELECT id FROM special_collections WHERE id = ?', [id]);
    if (!row) { cleanupTemp(req.file.path); return res.status(404).json({ success: false, error: 'Collection not found.' }); }

    const { ftpPath, publicUrl } = await uploadFile(req.file.path, req.file.filename, 'collections');
    cleanupTemp(req.file.path);

    await pool.query(
      `INSERT INTO media (filename, original_name, mime_type, size_bytes, ftp_path, public_url, entity_type, entity_id, uploaded_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [req.file.filename, req.file.originalname, req.file.mimetype,
       req.file.size, ftpPath, publicUrl, 'collection', id, req.admin.id],
    );
    await pool.query('UPDATE special_collections SET image_url = ? WHERE id = ?', [publicUrl, id]);
    res.json({ success: true, data: { publicUrl } });
  },
);

// ── PATCH /api/collections/:id/video (admin) ──────────────────────────────────
router.patch('/:id/video',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  uploadVideo('video'),
  handleMulterError,
  async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: 'No video file provided.' });
    const id = req.params.id;
    const [[row]] = await pool.query('SELECT id FROM special_collections WHERE id = ?', [id]);
    if (!row) { cleanupTemp(req.file.path); return res.status(404).json({ success: false, error: 'Collection not found.' }); }

    const { ftpPath, publicUrl } = await uploadFile(req.file.path, req.file.filename, 'collections');
    cleanupTemp(req.file.path);

    await pool.query(
      `INSERT INTO media (filename, original_name, mime_type, size_bytes, ftp_path, public_url, entity_type, entity_id, uploaded_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [req.file.filename, req.file.originalname, req.file.mimetype,
       req.file.size, ftpPath, publicUrl, 'collection', id, req.admin.id],
    );
    await pool.query('UPDATE special_collections SET video_url = ? WHERE id = ?', [publicUrl, id]);
    res.json({ success: true, data: { publicUrl } });
  },
);

// ── DELETE /api/collections/:id (admin) ───────────────────────────────────────
router.delete('/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  async (req, res) => {
    await pool.query('UPDATE special_collections SET is_active = 0 WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Collection deactivated.' });
  },
);

module.exports = router;
