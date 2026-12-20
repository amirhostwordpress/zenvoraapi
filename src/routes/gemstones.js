'use strict';

/**
 * Gemstone routes
 *
 * Public
 *   GET  /api/gemstones                 list (filterable: group_id, search, featured)
 *   GET  /api/gemstones/:slug           full detail
 *   GET  /api/gemstones/:slug/related   related gems
 *
 * Admin (protected)
 *   POST   /api/gemstones               create
 *   PUT    /api/gemstones/:id           update
 *   DELETE /api/gemstones/:id           delete
 *   PATCH  /api/gemstones/:id/image     replace image (upload to FTP)
 */

const router = require('express').Router();
const { body, query, param, validationResult } = require('express-validator');
const { pool }        = require('../db/connection');
const { requireAuth } = require('../middleware/auth');
const { uploadImage, uploadVideo, handleMulterError } = require('../middleware/upload');
const { uploadFile, cleanupTemp } = require('../utils/ftp');
const asyncHandler    = require('../utils/asyncHandler');

// ── helpers ──────────────────────────────────────────────────────────────────

function validate(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(422).json({ success: false, errors: errors.array() });
    return false;
  }
  return true;
}

/** Fetch the full gem detail object by slug. */
async function fetchGemDetail(slug) {
  const [[gem]] = await pool.query(
    `SELECT g.id, g.slug, g.name, g.group_id, g.color, g.summary, g.description,
            g.image_url, g.video_url, g.is_featured, g.sort_order, g.is_active,
            gg.title AS group_title, gg.slug AS group_slug
     FROM gemstones g
     JOIN gem_groups gg ON gg.id = g.group_id
     WHERE g.slug = ? AND g.is_active = 1`,
    [slug],
  );
  if (!gem) return null;

  const [[specs]]     = await pool.query('SELECT * FROM gem_specifications WHERE gemstone_id = ?', [gem.id]);
  const [[zodiac]]    = await pool.query('SELECT * FROM gem_zodiac WHERE gemstone_id = ?', [gem.id]);
  const [highlights]  = await pool.query('SELECT highlight FROM gem_highlights WHERE gemstone_id = ? ORDER BY sort_order', [gem.id]);
  const [care]        = await pool.query('SELECT instruction FROM gem_care WHERE gemstone_id = ? ORDER BY sort_order', [gem.id]);

  return {
    ...gem,
    specifications: specs   || {},
    zodiac:         zodiac  || {},
    highlights:     highlights.map(r => r.highlight),
    care:           care.map(r => r.instruction),
  };
}

// ── GET /api/gemstones ────────────────────────────────────────────────────────
router.get('/',
  query('group_id').optional().isString(),
  query('search').optional().isString().trim(),
  query('featured').optional().isBoolean(),
  query('include_inactive').optional().isBoolean(),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  asyncHandler(async (req, res) => {
    if (!validate(req, res)) return;
    const { group_id, search, featured, include_inactive, page = 1, limit = 48 } = req.query;
    const offset = (page - 1) * limit;

    let where  = include_inactive === 'true' ? '1 = 1' : 'g.is_active = 1';
    const params = [];

    if (group_id) {
      where += ' AND g.group_id = ?';
      params.push(group_id);
    }
    if (featured === 'true' || featured === true) {
      where += ' AND g.is_featured = 1';
    }
    if (search) {
      where += ' AND (g.name LIKE ? OR g.summary LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM gemstones g WHERE ${where}`, params,
    );
    const [rows] = await pool.query(
      `SELECT g.id, g.slug, g.name, g.group_id, g.color, g.summary, g.image_url, g.video_url,
              g.is_featured, g.is_active, gg.title AS group_title, gg.slug AS group_slug
       FROM gemstones g
       JOIN gem_groups gg ON gg.id = g.group_id
       WHERE ${where}
       ORDER BY g.sort_order, g.name
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({
      success: true,
      data:  rows,
      meta:  { total, page, limit, pages: Math.ceil(total / limit) },
    });
  }),
);

// ── GET /api/gemstones/:slug ──────────────────────────────────────────────────
router.get('/:slug', asyncHandler(async (req, res) => {
  const gem = await fetchGemDetail(req.params.slug);
  if (!gem) return res.status(404).json({ success: false, error: 'Gemstone not found.' });
  res.json({ success: true, data: gem });
}));

// ── GET /api/gemstones/:slug/related ─────────────────────────────────────────
router.get('/:slug/related', asyncHandler(async (req, res) => {
  const [[source]] = await pool.query(
    'SELECT id FROM gemstones WHERE slug = ? AND is_active = 1', [req.params.slug],
  );
  if (!source) return res.status(404).json({ success: false, error: 'Gemstone not found.' });

  const [rows] = await pool.query(
    `SELECT g.slug, g.name, g.color, g.summary, g.image_url, gg.title AS group_title
     FROM gem_related gr
     JOIN gemstones g ON g.id = gr.related_gemstone_id
     JOIN gem_groups gg ON gg.id = g.group_id
     WHERE gr.gemstone_id = ? AND g.is_active = 1
     ORDER BY gr.sort_order
     LIMIT 4`,
    [source.id],
  );
  res.json({ success: true, data: rows });
}));

// ── POST /api/gemstones (admin) ───────────────────────────────────────────────
router.post('/',
  requireAuth,
  body('slug').notEmpty().isSlug(),
  body('name').notEmpty().trim(),
  body('group_id').notEmpty(),
  body('color').notEmpty(),
  asyncHandler(async (req, res) => {
    if (!validate(req, res)) return;
    const { slug, name, group_id, color, summary = '', description = '',
            image_url = null, video_url = null, is_featured = 0, sort_order = 0 } = req.body;

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [result] = await conn.query(
        `INSERT INTO gemstones (slug,name,group_id,color,summary,description,image_url,video_url,is_featured,sort_order)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [slug, name, group_id, color, summary, description, image_url, video_url, is_featured ? 1 : 0, sort_order],
      );
      const id = result.insertId;

      await conn.query('INSERT INTO gem_specifications (gemstone_id) VALUES (?)', [id]);
      await conn.query('INSERT INTO gem_zodiac (gemstone_id) VALUES (?)', [id]);

      if (Array.isArray(req.body.highlights)) {
        for (let i = 0; i < req.body.highlights.length; i++) {
          await conn.query(
            'INSERT INTO gem_highlights (gemstone_id, highlight, sort_order) VALUES (?,?,?)',
            [id, req.body.highlights[i], i],
          );
        }
      }

      await conn.commit();
      res.status(201).json({ success: true, data: { id, slug } });
    } catch (err) {
      await conn.rollback();
      if (err.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ success: false, error: 'Slug already exists.' });
      }
      throw err;
    } finally {
      conn.release();
    }
  }),
);

// ── PUT /api/gemstones/:id (admin) ────────────────────────────────────────────
router.put('/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  asyncHandler(async (req, res) => {
    if (!validate(req, res)) return;
    const id = req.params.id;
    const { name, group_id, color, summary, description, image_url, video_url,
            is_featured, sort_order, is_active,
            specifications, zodiac, highlights, care } = req.body;

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query(
        `UPDATE gemstones SET
           name        = COALESCE(?, name),
           group_id    = COALESCE(?, group_id),
           color       = COALESCE(?, color),
           summary     = COALESCE(?, summary),
           description = COALESCE(?, description),
           image_url   = COALESCE(?, image_url),
           video_url   = COALESCE(?, video_url),
           is_featured = COALESCE(?, is_featured),
           sort_order  = COALESCE(?, sort_order),
           is_active   = COALESCE(?, is_active)
         WHERE id = ?`,
        [name, group_id, color, summary, description, image_url, video_url,
         is_featured != null ? (is_featured ? 1 : 0) : null,
         sort_order, is_active != null ? (is_active ? 1 : 0) : null, id],
      );

      if (specifications) {
        await conn.query(
          `INSERT INTO gem_specifications (gemstone_id, origin, colour, clarity, cut, carat, dimensions, hardness, treatment, certification)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             origin=VALUES(origin), colour=VALUES(colour), clarity=VALUES(clarity),
             cut=VALUES(cut), carat=VALUES(carat), dimensions=VALUES(dimensions),
             hardness=VALUES(hardness), treatment=VALUES(treatment), certification=VALUES(certification)`,
          [id, specifications.origin, specifications.colour, specifications.clarity,
           specifications.cut, specifications.carat, specifications.dimensions,
           specifications.hardness, specifications.treatment, specifications.certification],
        );
      }

      if (zodiac) {
        await conn.query(
          `INSERT INTO gem_zodiac (gemstone_id, rashi, planet, meaning)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE rashi=VALUES(rashi), planet=VALUES(planet), meaning=VALUES(meaning)`,
          [id, zodiac.rashi, zodiac.planet, zodiac.meaning],
        );
      }

      if (Array.isArray(highlights)) {
        await conn.query('DELETE FROM gem_highlights WHERE gemstone_id = ?', [id]);
        for (let i = 0; i < highlights.length; i++) {
          await conn.query(
            'INSERT INTO gem_highlights (gemstone_id, highlight, sort_order) VALUES (?,?,?)',
            [id, highlights[i], i],
          );
        }
      }

      if (Array.isArray(care)) {
        await conn.query('DELETE FROM gem_care WHERE gemstone_id = ?', [id]);
        for (let i = 0; i < care.length; i++) {
          await conn.query(
            'INSERT INTO gem_care (gemstone_id, instruction, sort_order) VALUES (?,?,?)',
            [id, care[i], i],
          );
        }
      }

      await conn.commit();
      res.json({ success: true, message: 'Gemstone updated.' });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }),
);

// ── PATCH /api/gemstones/:id/image (admin — FTP upload) ───────────────────────
router.patch('/:id/image',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  uploadImage('image'),
  handleMulterError,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No image file provided.' });
    }
    const id = req.params.id;

    const [[gem]] = await pool.query('SELECT image_url FROM gemstones WHERE id = ?', [id]);
    if (!gem) {
      cleanupTemp(req.file.path);
      return res.status(404).json({ success: false, error: 'Gemstone not found.' });
    }

    const { ftpPath, publicUrl } = await uploadFile(req.file.path, req.file.filename, 'gemstones');
    cleanupTemp(req.file.path);

    await pool.query(
      `INSERT INTO media (filename, original_name, mime_type, size_bytes, ftp_path, public_url, entity_type, entity_id, uploaded_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [req.file.filename, req.file.originalname, req.file.mimetype,
       req.file.size, ftpPath, publicUrl, 'gemstone', id, req.admin.id],
    );

    await pool.query('UPDATE gemstones SET image_url = ? WHERE id = ?', [publicUrl, id]);
    res.json({ success: true, data: { publicUrl } });
  }),
);

// ── PATCH /api/gemstones/:id/video (admin — FTP upload) ───────────────────────
router.patch('/:id/video',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  uploadVideo('video'),
  handleMulterError,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No video file provided.' });
    }
    const id = req.params.id;

    const [[gem]] = await pool.query('SELECT id FROM gemstones WHERE id = ?', [id]);
    if (!gem) {
      cleanupTemp(req.file.path);
      return res.status(404).json({ success: false, error: 'Gemstone not found.' });
    }

    const { ftpPath, publicUrl } = await uploadFile(req.file.path, req.file.filename, 'gemstones');
    cleanupTemp(req.file.path);

    await pool.query(
      `INSERT INTO media (filename, original_name, mime_type, size_bytes, ftp_path, public_url, entity_type, entity_id, uploaded_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [req.file.filename, req.file.originalname, req.file.mimetype,
       req.file.size, ftpPath, publicUrl, 'gemstone', id, req.admin.id],
    );

    await pool.query('UPDATE gemstones SET video_url = ? WHERE id = ?', [publicUrl, id]);
    res.json({ success: true, data: { publicUrl } });
  }),
);

// ── DELETE /api/gemstones/:id (admin) ─────────────────────────────────────────
router.delete('/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  asyncHandler(async (req, res) => {
    const [[gem]] = await pool.query('SELECT id FROM gemstones WHERE id = ?', [req.params.id]);
    if (!gem) return res.status(404).json({ success: false, error: 'Gemstone not found.' });
    await pool.query('UPDATE gemstones SET is_active = 0 WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Gemstone deactivated.' });
  }),
);

module.exports = router;
