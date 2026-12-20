'use strict';

/**
 * Site content routes — FAQs, trust badges, hero slides, guide points
 *
 * Public
 *   GET /api/site/faqs
 *   GET /api/site/trust-badges
 *   GET /api/site/hero-slides
 *   GET /api/site/guide-points
 *   GET /api/site/gem-groups
 *
 * Admin (protected)
 *   POST/PUT/DELETE for each resource
 *   PATCH /api/site/hero-slides/:id/image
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

// ═══════════════════════════════════════════════════════════════════
// GEM GROUPS
// ═══════════════════════════════════════════════════════════════════

router.get('/gem-groups', async (req, res) => {
  const includeInactive = req.query.include_inactive === 'true';
  const [rows] = await pool.query(
    `SELECT id, slug, title, tagline, description, image_gem, image_url, video_url, is_active
     FROM gem_groups ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY sort_order`,
  );
  res.json({ success: true, data: rows });
});

router.put('/gem-groups/:id',
  requireAuth,
  param('id').notEmpty(),
  async (req, res) => {
    const { title, tagline, description, image_gem, image_url, video_url, hero_prompt, sort_order, is_active } = req.body;
    await pool.query(
      `UPDATE gem_groups SET
         title       = COALESCE(?, title),
         tagline     = COALESCE(?, tagline),
         description = COALESCE(?, description),
         image_gem   = COALESCE(?, image_gem),
         image_url   = COALESCE(?, image_url),
         video_url   = COALESCE(?, video_url),
         hero_prompt = COALESCE(?, hero_prompt),
         sort_order  = COALESCE(?, sort_order),
         is_active   = COALESCE(?, is_active)
       WHERE id = ?`,
      [title, tagline, description, image_gem, image_url, video_url, hero_prompt, sort_order,
       is_active != null ? (is_active ? 1 : 0) : null, req.params.id],
    );
    res.json({ success: true, message: 'Group updated.' });
  },
);

// ── PATCH /api/site/gem-groups/:id/image (admin — FTP upload) ────────────────
router.patch('/gem-groups/:id/image',
  requireAuth,
  param('id').notEmpty(),
  uploadImage('image'),
  handleMulterError,
  async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: 'No image file provided.' });
    const { ftpPath, publicUrl } = await uploadFile(req.file.path, req.file.filename, 'gem-groups');
    cleanupTemp(req.file.path);
    await pool.query(
      `INSERT INTO media (filename,original_name,mime_type,size_bytes,ftp_path,public_url,entity_type,entity_id,uploaded_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [req.file.filename, req.file.originalname, req.file.mimetype,
       req.file.size, ftpPath, publicUrl, 'gem_group', null, req.admin.id],
    );
    await pool.query('UPDATE gem_groups SET image_url = ? WHERE id = ?', [publicUrl, req.params.id]);
    res.json({ success: true, data: { publicUrl } });
  },
);

// ── PATCH /api/site/gem-groups/:id/video (admin — FTP upload) ────────────────
router.patch('/gem-groups/:id/video',
  requireAuth,
  param('id').notEmpty(),
  uploadVideo('video'),
  handleMulterError,
  async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: 'No video file provided.' });
    const { ftpPath, publicUrl } = await uploadFile(req.file.path, req.file.filename, 'gem-groups');
    cleanupTemp(req.file.path);
    await pool.query(
      `INSERT INTO media (filename,original_name,mime_type,size_bytes,ftp_path,public_url,entity_type,entity_id,uploaded_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [req.file.filename, req.file.originalname, req.file.mimetype,
       req.file.size, ftpPath, publicUrl, 'gem_group', null, req.admin.id],
    );
    await pool.query('UPDATE gem_groups SET video_url = ? WHERE id = ?', [publicUrl, req.params.id]);
    res.json({ success: true, data: { publicUrl } });
  },
);

// ═══════════════════════════════════════════════════════════════════
// FAQs
// ═══════════════════════════════════════════════════════════════════

router.get('/faqs', async (req, res) => {
  const includeInactive = req.query.include_inactive === 'true';
  const [rows] = await pool.query(
    `SELECT id, question, answer, sort_order, is_active
     FROM faqs ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY sort_order`,
  );
  res.json({ success: true, data: rows });
});

router.post('/faqs',
  requireAuth,
  body('question').notEmpty().trim(),
  body('answer').notEmpty().trim(),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { question, answer, sort_order = 0 } = req.body;
    const [r] = await pool.query(
      'INSERT INTO faqs (question, answer, sort_order) VALUES (?,?,?)', [question, answer, sort_order],
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  },
);

router.put('/faqs/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  async (req, res) => {
    const { question, answer, sort_order, is_active } = req.body;
    await pool.query(
      `UPDATE faqs SET
         question   = COALESCE(?, question),
         answer     = COALESCE(?, answer),
         sort_order = COALESCE(?, sort_order),
         is_active  = COALESCE(?, is_active)
       WHERE id = ?`,
      [question, answer, sort_order, is_active != null ? (is_active ? 1 : 0) : null, req.params.id],
    );
    res.json({ success: true, message: 'FAQ updated.' });
  },
);

router.delete('/faqs/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  async (req, res) => {
    await pool.query('UPDATE faqs SET is_active = 0 WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'FAQ deactivated.' });
  },
);

// ═══════════════════════════════════════════════════════════════════
// TRUST BADGES
// ═══════════════════════════════════════════════════════════════════

router.get('/trust-badges', async (req, res) => {
  const includeInactive = req.query.include_inactive === 'true';
  const [rows] = await pool.query(
    `SELECT id, icon, title, text, sort_order, is_active
     FROM trust_badges ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY sort_order`,
  );
  res.json({ success: true, data: rows });
});

router.post('/trust-badges',
  requireAuth,
  body('icon').notEmpty(),
  body('title').notEmpty().trim(),
  body('text').notEmpty().trim(),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { icon, title, text, sort_order = 0 } = req.body;
    const [r] = await pool.query(
      'INSERT INTO trust_badges (icon, title, text, sort_order) VALUES (?,?,?,?)',
      [icon, title, text, sort_order],
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  },
);

router.put('/trust-badges/:id',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  async (req, res) => {
    const { icon, title, text, sort_order, is_active } = req.body;
    await pool.query(
      `UPDATE trust_badges SET icon=COALESCE(?,icon), title=COALESCE(?,title),
         text=COALESCE(?,text), sort_order=COALESCE(?,sort_order),
         is_active=COALESCE(?,is_active) WHERE id=?`,
      [icon, title, text, sort_order, is_active != null ? (is_active ? 1 : 0) : null, req.params.id],
    );
    res.json({ success: true, message: 'Badge updated.' });
  },
);

router.delete('/trust-badges/:id', requireAuth, async (req, res) => {
  await pool.query('UPDATE trust_badges SET is_active = 0 WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'Badge deactivated.' });
});

// ═══════════════════════════════════════════════════════════════════
// HERO SLIDES
// ═══════════════════════════════════════════════════════════════════

router.get('/hero-slides', async (req, res) => {
  const includeInactive = req.query.include_inactive === 'true';
  const [rows] = await pool.query(
    `SELECT id, image_url, eyebrow, title, description,
            primary_cta_label, primary_cta_href, secondary_cta_label, secondary_cta_href, sort_order, is_active
     FROM hero_slides ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY sort_order`,
  );
  res.json({ success: true, data: rows });
});

router.post('/hero-slides',
  requireAuth,
  body('title').notEmpty().trim(),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { image_url = null, eyebrow = '', title, description = '',
            primary_cta_label = '', primary_cta_href = '',
            secondary_cta_label = '', secondary_cta_href = '', sort_order = 0 } = req.body;
    const [r] = await pool.query(
      `INSERT INTO hero_slides
         (image_url,eyebrow,title,description,primary_cta_label,primary_cta_href,secondary_cta_label,secondary_cta_href,sort_order)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [image_url, eyebrow, title, description,
       primary_cta_label, primary_cta_href, secondary_cta_label, secondary_cta_href, sort_order],
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  },
);

router.put('/hero-slides/:id', requireAuth, param('id').isInt({ min: 1 }).toInt(), async (req, res) => {
  const { eyebrow, title, description, primary_cta_label, primary_cta_href,
          secondary_cta_label, secondary_cta_href, sort_order, is_active } = req.body;
  await pool.query(
    `UPDATE hero_slides SET
       eyebrow             = COALESCE(?, eyebrow),
       title               = COALESCE(?, title),
       description         = COALESCE(?, description),
       primary_cta_label   = COALESCE(?, primary_cta_label),
       primary_cta_href    = COALESCE(?, primary_cta_href),
       secondary_cta_label = COALESCE(?, secondary_cta_label),
       secondary_cta_href  = COALESCE(?, secondary_cta_href),
       sort_order          = COALESCE(?, sort_order),
       is_active           = COALESCE(?, is_active)
     WHERE id = ?`,
    [eyebrow, title, description, primary_cta_label, primary_cta_href,
     secondary_cta_label, secondary_cta_href, sort_order,
     is_active != null ? (is_active ? 1 : 0) : null, req.params.id],
  );
  res.json({ success: true, message: 'Slide updated.' });
});

router.patch('/hero-slides/:id/image',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  uploadImage('image'),
  handleMulterError,
  async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: 'No image file provided.' });
    const { ftpPath, publicUrl } = await uploadFile(req.file.path, req.file.filename, 'hero');
    cleanupTemp(req.file.path);
    await pool.query(
      `INSERT INTO media (filename,original_name,mime_type,size_bytes,ftp_path,public_url,entity_type,entity_id,uploaded_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [req.file.filename, req.file.originalname, req.file.mimetype,
       req.file.size, ftpPath, publicUrl, 'hero_slide', req.params.id, req.admin.id],
    );
    await pool.query('UPDATE hero_slides SET image_url = ? WHERE id = ?', [publicUrl, req.params.id]);
    res.json({ success: true, data: { publicUrl } });
  },
);

router.delete('/hero-slides/:id', requireAuth, async (req, res) => {
  await pool.query('UPDATE hero_slides SET is_active = 0 WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'Slide deactivated.' });
});

// ═══════════════════════════════════════════════════════════════════
// GUIDE POINTS
// ═══════════════════════════════════════════════════════════════════

router.get('/guide-points', async (req, res) => {
  const includeInactive = req.query.include_inactive === 'true';
  const [rows] = await pool.query(
    `SELECT id, title, text, image_url, sort_order, is_active
     FROM guide_points ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY sort_order`,
  );
  res.json({ success: true, data: rows });
});

router.post('/guide-points', requireAuth,
  body('title').notEmpty().trim(),
  body('text').notEmpty().trim(),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { title, text, image_prompt = '', sort_order = 0 } = req.body;
    const [r] = await pool.query(
      'INSERT INTO guide_points (title, text, image_prompt, sort_order) VALUES (?,?,?,?)',
      [title, text, image_prompt, sort_order],
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  },
);

router.put('/guide-points/:id', requireAuth, async (req, res) => {
  const { title, text, image_prompt, image_url, sort_order, is_active } = req.body;
  await pool.query(
    `UPDATE guide_points SET title=COALESCE(?,title), text=COALESCE(?,text),
       image_prompt=COALESCE(?,image_prompt), image_url=COALESCE(?,image_url),
       sort_order=COALESCE(?,sort_order),
       is_active=COALESCE(?,is_active) WHERE id=?`,
    [title, text, image_prompt, image_url, sort_order,
     is_active != null ? (is_active ? 1 : 0) : null, req.params.id],
  );
  res.json({ success: true, message: 'Guide point updated.' });
});

// ── PATCH /api/site/guide-points/:id/image (admin — FTP upload) ──────────────
router.patch('/guide-points/:id/image',
  requireAuth,
  param('id').isInt({ min: 1 }).toInt(),
  uploadImage('image'),
  handleMulterError,
  async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: 'No image file provided.' });
    const { ftpPath, publicUrl } = await uploadFile(req.file.path, req.file.filename, 'guide');
    cleanupTemp(req.file.path);
    await pool.query(
      `INSERT INTO media (filename,original_name,mime_type,size_bytes,ftp_path,public_url,entity_type,entity_id,uploaded_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [req.file.filename, req.file.originalname, req.file.mimetype,
       req.file.size, ftpPath, publicUrl, 'guide_point', req.params.id, req.admin.id],
    );
    await pool.query('UPDATE guide_points SET image_url = ? WHERE id = ?', [publicUrl, req.params.id]);
    res.json({ success: true, data: { publicUrl } });
  },
);

router.delete('/guide-points/:id', requireAuth, async (req, res) => {
  await pool.query('UPDATE guide_points SET is_active = 0 WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'Guide point deactivated.' });
});

// ═══════════════════════════════════════════════════════════════════
// SITE SETTINGS — singleton content blocks stored as key/value JSON
// ═══════════════════════════════════════════════════════════════════

/** Return every settings block as a single `{ key: value }` object. */
router.get('/settings', async (_req, res) => {
  const [rows] = await pool.query('SELECT setting_key, value FROM site_settings');
  const data = {};
  for (const row of rows) {
    data[row.setting_key] = typeof row.value === 'string' ? JSON.parse(row.value) : row.value;
  }
  res.json({ success: true, data });
});

router.put('/settings/:key',
  requireAuth,
  param('key').notEmpty().trim(),
  async (req, res) => {
    if (!validate(req, res)) return;
    const { value } = req.body ?? {};
    if (value === undefined || value === null) {
      return res.status(422).json({ success: false, error: 'Missing value.' });
    }
    await pool.query(
      `INSERT INTO site_settings (setting_key, value) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE value = VALUES(value)`,
      [req.params.key, JSON.stringify(value)],
    );
    res.json({ success: true, message: 'Settings saved.' });
  },
);

// ── PATCH /api/site/settings/:key/image (admin — FTP upload) ─────────────────
// Uploads an image and merges the resulting publicUrl back into a JSON settings
// block. Multipart body: the image file plus optional text fields:
//   field — the property to set on the block (default 'imageUrl').
//   index — when the block stores an array under `field` (e.g. meanings.items),
//           set the Nth item's `imageUrl` instead of the block root.
router.patch('/settings/:key/image',
  requireAuth,
  param('key').notEmpty().trim(),
  uploadImage('image'),
  handleMulterError,
  async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: 'No image file provided.' });
    const { field = 'imageUrl', index } = req.body ?? {};
    const { ftpPath, publicUrl } = await uploadFile(req.file.path, req.file.filename, 'site');
    cleanupTemp(req.file.path);

    const [rows] = await pool.query(
      'SELECT value FROM site_settings WHERE setting_key = ?', [req.params.key],
    );
    let block = rows.length && rows[0].value
      ? (typeof rows[0].value === 'string' ? JSON.parse(rows[0].value) : rows[0].value)
      : {};

    if (index !== undefined && index !== null && index !== '') {
      const list = block[field];
      if (Array.isArray(list) && list[Number(index)]) {
        list[Number(index)].imageUrl = publicUrl;
      }
    } else {
      block[field] = publicUrl;
    }

    await pool.query(
      `INSERT INTO site_settings (setting_key, value) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE value = VALUES(value)`,
      [req.params.key, JSON.stringify(block)],
    );

    await pool.query(
      `INSERT INTO media (filename,original_name,mime_type,size_bytes,ftp_path,public_url,entity_type,entity_id,uploaded_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [req.file.filename, req.file.originalname, req.file.mimetype,
       req.file.size, ftpPath, publicUrl, 'site_setting', null, req.admin.id],
    );

    res.json({ success: true, data: { publicUrl, value: block } });
  },
);

module.exports = router;
