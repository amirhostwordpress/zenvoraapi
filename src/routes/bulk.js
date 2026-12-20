'use strict';

/**
 * Bulk activate / deactivate for admin list resources.
 *
 * Admin (protected)
 *   PATCH /api/bulk/active   body: { resource, ids: number[], is_active: boolean }
 *
 * A single generic endpoint so every catalogue/content list can toggle the
 * shared `is_active` flag (soft delete) for many rows at once.
 */

const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { pool }        = require('../db/connection');
const asyncHandler    = require('../utils/asyncHandler');

// resource key → physical table name (all expose `id` + `is_active`)
const RESOURCES = {
  'gemstones':    'gemstones',
  'categories':   'categories',
  'collections':  'special_collections',
  'gem-groups':   'gem_groups',
  'faqs':         'faqs',
  'trust-badges': 'trust_badges',
  'hero-slides':  'hero_slides',
  'guide-points': 'guide_points',
};

// ── PATCH /api/bulk/active (admin) ────────────────────────────────────────────
router.patch('/active', requireAuth, asyncHandler(async (req, res) => {
  const { resource, ids, is_active } = req.body ?? {};

  const table = RESOURCES[resource];
  if (!table) return res.status(422).json({ success: false, error: 'Unknown resource.' });
  if (typeof is_active !== 'boolean') {
    return res.status(422).json({ success: false, error: 'is_active must be a boolean.' });
  }

  const numericIds = Array.isArray(ids)
    ? ids.map((i) => Number(i)).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  if (numericIds.length === 0) {
    return res.status(422).json({ success: false, error: 'No items selected.' });
  }

  const placeholders = numericIds.map(() => '?').join(',');
  const [result] = await pool.query(
    `UPDATE \`${table}\` SET is_active = ? WHERE id IN (${placeholders})`,
    [is_active ? 1 : 0, ...numericIds],
  );

  res.json({ success: true, data: { updated: result.affectedRows } });
}));

module.exports = router;
