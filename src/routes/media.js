'use strict';

/**
 * Media library routes
 *
 * Admin only
 *   GET    /api/media               list all media (filterable by entity_type)
 *   POST   /api/media/upload        upload one or more files to FTP
 *   DELETE /api/media/:id           delete from FTP + DB
 */

const router = require('express').Router();
const { query, param, validationResult } = require('express-validator');
const { pool }        = require('../db/connection');
const { requireAuth } = require('../middleware/auth');
const { uploadMedia, handleMulterError } = require('../middleware/upload');
const { uploadFile, deleteFile, cleanupTemp } = require('../utils/ftp');

function validate(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) { res.status(422).json({ success: false, errors: errors.array() }); return false; }
  return true;
}

// ── GET /api/media ────────────────────────────────────────────────────────────
router.get('/',
  requireAuth,
  query('entity_type').optional().isString(),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { entity_type, page = 1, limit = 40 } = req.query;
    const offset = (page - 1) * limit;

    let where = '1=1';
    const params = [];
    if (entity_type) { where += ' AND entity_type = ?'; params.push(entity_type); }

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM media WHERE ${where}`, params);
    const [rows] = await pool.query(
      `SELECT id, filename, original_name, mime_type, size_bytes, public_url,
              entity_type, entity_id, created_at
       FROM media WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({ success: true, data: rows, meta: { total, page, limit } });
  },
);

// ── POST /api/media/upload ────────────────────────────────────────────────────
router.post('/upload',
  requireAuth,
  uploadMedia(10),
  handleMulterError,
  async (req, res) => {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, error: 'No files provided.' });
    }

    const { entity_type = null, entity_id = null, sub_dir = '' } = req.body;
    const uploaded = [];

    for (const file of req.files) {
      const { ftpPath, publicUrl } = await uploadFile(file.path, file.filename, sub_dir);
      cleanupTemp(file.path);

      const [result] = await pool.query(
        `INSERT INTO media (filename, original_name, mime_type, size_bytes, ftp_path, public_url, entity_type, entity_id, uploaded_by)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [file.filename, file.originalname, file.mimetype,
         file.size, ftpPath, publicUrl,
         entity_type, entity_id ? parseInt(entity_id, 10) : null,
         req.admin.id],
      );

      uploaded.push({ id: result.insertId, filename: file.filename, publicUrl });
    }

    res.status(201).json({ success: true, data: uploaded });
  },
);

// ── DELETE /api/media/:id ─────────────────────────────────────────────────────
router.delete('/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  async (req, res) => {
    const [[row]] = await pool.query('SELECT ftp_path FROM media WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ success: false, error: 'Media not found.' });

    await deleteFile(row.ftp_path);
    await pool.query('DELETE FROM media WHERE id = ?', [req.params.id]);

    res.json({ success: true, message: 'File deleted.' });
  },
);

module.exports = router;
