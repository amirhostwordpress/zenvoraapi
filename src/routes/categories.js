'use strict';

/**
 * Category routes
 *
 * Public
 *   GET  /api/categories          list all active categories
 *   GET  /api/categories/:slug    single category + its gemstones / collections
 *
 * Admin (protected)
 *   POST   /api/categories        create
 *   PUT    /api/categories/:id    update
 */

const router = require('express').Router();
const { body, param, validationResult } = require('express-validator');
const { pool }        = require('../db/connection');
const { requireAuth } = require('../middleware/auth');

function validate(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) { res.status(422).json({ success: false, errors: errors.array() }); return false; }
  return true;
}

// ── GET /api/categories ───────────────────────────────────────────────────────
router.get('/', async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT id, slug, title, tagline, description, long_description, kind, group_id, sort_order
     FROM categories WHERE is_active = 1 ORDER BY sort_order, title`,
  );
  res.json({ success: true, data: rows });
});

// ── GET /api/categories/:slug ─────────────────────────────────────────────────
router.get('/:slug', async (req, res) => {
  const [[cat]] = await pool.query(
    `SELECT id, slug, title, tagline, description, long_description, hero_prompt, kind, group_id
     FROM categories WHERE slug = ? AND is_active = 1`,
    [req.params.slug],
  );
  if (!cat) return res.status(404).json({ success: false, error: 'Category not found.' });

  if (cat.kind === 'gemstones' && cat.group_id) {
    const [gems] = await pool.query(
      `SELECT id, slug, name, color, summary, image_url, is_featured
       FROM gemstones WHERE group_id = ? AND is_active = 1 ORDER BY sort_order, name`,
      [cat.group_id],
    );
    return res.json({ success: true, data: { ...cat, items: gems } });
  }

  if (cat.kind === 'collections') {
    const [cols] = await pool.query(
      'SELECT id, title, description, image_url FROM special_collections WHERE is_active = 1 ORDER BY sort_order',
    );
    return res.json({ success: true, data: { ...cat, items: cols } });
  }

  res.json({ success: true, data: cat });
});

// ── POST /api/categories (admin) ──────────────────────────────────────────────
router.post('/',
  requireAuth,
  body('slug').notEmpty(),
  body('title').notEmpty().trim(),
  body('kind').isIn(['gemstones', 'collections']),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { slug, title, tagline = '', description = '', long_description = '',
            hero_prompt = '', kind, group_id = null, sort_order = 0 } = req.body;
    try {
      const [result] = await pool.query(
        `INSERT INTO categories (slug,title,tagline,description,long_description,hero_prompt,kind,group_id,sort_order)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [slug, title, tagline, description, long_description, hero_prompt, kind, group_id, sort_order],
      );
      res.status(201).json({ success: true, data: { id: result.insertId, slug } });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, error: 'Slug already exists.' });
      throw err;
    }
  },
);

// ── PUT /api/categories/:id (admin) ───────────────────────────────────────────
router.put('/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { title, tagline, description, long_description, hero_prompt, sort_order, is_active } = req.body;
    await pool.query(
      `UPDATE categories SET
         title            = COALESCE(?, title),
         tagline          = COALESCE(?, tagline),
         description      = COALESCE(?, description),
         long_description = COALESCE(?, long_description),
         hero_prompt      = COALESCE(?, hero_prompt),
         sort_order       = COALESCE(?, sort_order),
         is_active        = COALESCE(?, is_active)
       WHERE id = ?`,
      [title, tagline, description, long_description, hero_prompt, sort_order,
       is_active != null ? (is_active ? 1 : 0) : null, req.params.id],
    );
    res.json({ success: true, message: 'Category updated.' });
  },
);

module.exports = router;
