'use strict';

/**
 * Migration script — creates every table the Zenvora Gems backend needs.
 * Run once: `npm run migrate`
 * Safe to re-run; all CREATE TABLE statements use IF NOT EXISTS.
 */

require('dotenv').config();
const { pool, testConnection } = require('./connection');

const SQL_STATEMENTS = [

  // ─── Gem Groups ───────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS gem_groups (
    id           VARCHAR(20)   NOT NULL,
    slug         VARCHAR(60)   NOT NULL,
    title        VARCHAR(120)  NOT NULL,
    tagline      VARCHAR(255)  NOT NULL,
    description  TEXT          NOT NULL,
    image_gem    VARCHAR(120)  NOT NULL,
    image_url    VARCHAR(512),
    video_url    VARCHAR(512),
    hero_prompt  TEXT,
    sort_order   TINYINT UNSIGNED NOT NULL DEFAULT 0,
    is_active    TINYINT(1)    NOT NULL DEFAULT 1,
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_gem_groups_slug (slug)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Gemstones ────────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS gemstones (
    id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    slug         VARCHAR(120)  NOT NULL,
    name         VARCHAR(120)  NOT NULL,
    group_id     VARCHAR(20)   NOT NULL,
    color        VARCHAR(20)   NOT NULL,
    summary      TEXT,
    description  TEXT,
    image_url    VARCHAR(512),
    video_url    VARCHAR(512),
    is_featured  TINYINT(1)    NOT NULL DEFAULT 0,
    sort_order   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    is_active    TINYINT(1)    NOT NULL DEFAULT 1,
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_gemstones_slug (slug),
    KEY idx_gemstones_group (group_id),
    KEY idx_gemstones_featured (is_featured),
    CONSTRAINT fk_gemstones_group
      FOREIGN KEY (group_id) REFERENCES gem_groups (id)
      ON UPDATE CASCADE ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Gemstone Highlights ─────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS gem_highlights (
    id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    gemstone_id  INT UNSIGNED  NOT NULL,
    highlight    VARCHAR(255)  NOT NULL,
    sort_order   TINYINT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_gem_highlights_gem (gemstone_id),
    CONSTRAINT fk_gem_highlights_gem
      FOREIGN KEY (gemstone_id) REFERENCES gemstones (id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Gemstone Specifications ──────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS gem_specifications (
    gemstone_id  INT UNSIGNED  NOT NULL,
    origin       VARCHAR(255),
    colour       VARCHAR(120),
    clarity      VARCHAR(255),
    cut          VARCHAR(255),
    carat        VARCHAR(120),
    dimensions   VARCHAR(255),
    hardness     VARCHAR(20),
    treatment    TEXT,
    certification TEXT,
    PRIMARY KEY (gemstone_id),
    CONSTRAINT fk_gem_specs_gem
      FOREIGN KEY (gemstone_id) REFERENCES gemstones (id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Gemstone Zodiac / Planetary ─────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS gem_zodiac (
    gemstone_id  INT UNSIGNED  NOT NULL,
    rashi        VARCHAR(120),
    planet       VARCHAR(120),
    meaning      TEXT,
    PRIMARY KEY (gemstone_id),
    CONSTRAINT fk_gem_zodiac_gem
      FOREIGN KEY (gemstone_id) REFERENCES gemstones (id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Gemstone Care Instructions ───────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS gem_care (
    id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    gemstone_id  INT UNSIGNED  NOT NULL,
    instruction  TEXT          NOT NULL,
    sort_order   TINYINT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_gem_care_gem (gemstone_id),
    CONSTRAINT fk_gem_care_gem
      FOREIGN KEY (gemstone_id) REFERENCES gemstones (id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Gemstone Related Links ───────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS gem_related (
    gemstone_id         INT UNSIGNED  NOT NULL,
    related_gemstone_id INT UNSIGNED  NOT NULL,
    sort_order          TINYINT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (gemstone_id, related_gemstone_id),
    KEY idx_gem_related_target (related_gemstone_id),
    CONSTRAINT fk_gem_related_source
      FOREIGN KEY (gemstone_id) REFERENCES gemstones (id)
      ON DELETE CASCADE,
    CONSTRAINT fk_gem_related_target
      FOREIGN KEY (related_gemstone_id) REFERENCES gemstones (id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Categories ───────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS categories (
    id               INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    slug             VARCHAR(80)   NOT NULL,
    title            VARCHAR(120)  NOT NULL,
    tagline          VARCHAR(255),
    description      TEXT,
    long_description TEXT,
    hero_prompt      TEXT,
    image_url        VARCHAR(512),
    video_url        VARCHAR(512),
    kind             ENUM('gemstones','collections') NOT NULL DEFAULT 'gemstones',
    group_id         VARCHAR(20),
    sort_order       TINYINT UNSIGNED NOT NULL DEFAULT 0,
    is_active        TINYINT(1)    NOT NULL DEFAULT 1,
    created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_categories_slug (slug)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Special Collections ──────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS special_collections (
    id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    title        VARCHAR(120)  NOT NULL,
    description  TEXT,
    image_prompt TEXT,
    image_url    VARCHAR(512),
    video_url    VARCHAR(512),
    sort_order   TINYINT UNSIGNED NOT NULL DEFAULT 0,
    is_active    TINYINT(1)    NOT NULL DEFAULT 1,
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Featured Gems (home page picks) ─────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS featured_gems (
    id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    gemstone_id  INT UNSIGNED  NOT NULL,
    sort_order   TINYINT UNSIGNED NOT NULL DEFAULT 0,
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_featured_gem (gemstone_id),
    CONSTRAINT fk_featured_gems_gem
      FOREIGN KEY (gemstone_id) REFERENCES gemstones (id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Hero Slides ──────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS hero_slides (
    id                  INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    image_url           VARCHAR(512),
    eyebrow             VARCHAR(120),
    title               VARCHAR(255)  NOT NULL,
    description         TEXT,
    primary_cta_label   VARCHAR(80),
    primary_cta_href    VARCHAR(255),
    secondary_cta_label VARCHAR(80),
    secondary_cta_href  VARCHAR(255),
    sort_order          TINYINT UNSIGNED NOT NULL DEFAULT 0,
    is_active           TINYINT(1)    NOT NULL DEFAULT 1,
    created_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Trust Badges ─────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS trust_badges (
    id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    icon       VARCHAR(10)   NOT NULL,
    title      VARCHAR(80)   NOT NULL,
    text       VARCHAR(255)  NOT NULL,
    sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
    is_active  TINYINT(1)    NOT NULL DEFAULT 1,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── FAQs ─────────────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS faqs (
    id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    question   TEXT          NOT NULL,
    answer     TEXT          NOT NULL,
    sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
    is_active  TINYINT(1)    NOT NULL DEFAULT 1,
    created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Guide Points ─────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS guide_points (
    id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    title        VARCHAR(80)   NOT NULL,
    text         TEXT          NOT NULL,
    image_prompt TEXT,
    image_url    VARCHAR(512),
    sort_order   TINYINT UNSIGNED NOT NULL DEFAULT 0,
    is_active    TINYINT(1)    NOT NULL DEFAULT 1,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Contact Enquiries ────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS contacts (
    id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    name         VARCHAR(120)  NOT NULL,
    email        VARCHAR(255),
    phone        VARCHAR(30),
    subject      VARCHAR(120),
    message      TEXT          NOT NULL,
    gem_name     VARCHAR(120),
    status       ENUM('new','read','replied','closed') NOT NULL DEFAULT 'new',
    ip_address   VARCHAR(45),
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_contacts_status (status),
    KEY idx_contacts_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Media Library ────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS media (
    id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    filename     VARCHAR(255)  NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    mime_type    VARCHAR(80)   NOT NULL,
    size_bytes   INT UNSIGNED  NOT NULL DEFAULT 0,
    ftp_path     VARCHAR(512)  NOT NULL,
    public_url   VARCHAR(512)  NOT NULL,
    entity_type  VARCHAR(60),
    entity_id    INT UNSIGNED,
    uploaded_by  INT UNSIGNED,
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_media_entity (entity_type, entity_id),
    KEY idx_media_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Admins ───────────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS admins (
    id            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    name          VARCHAR(120)  NOT NULL,
    email         VARCHAR(255)  NOT NULL,
    password_hash VARCHAR(255)  NOT NULL,
    role          ENUM('super','editor') NOT NULL DEFAULT 'editor',
    is_active     TINYINT(1)    NOT NULL DEFAULT 1,
    last_login_at DATETIME,
    created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_admins_email (email)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Refresh Tokens ───────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS refresh_tokens (
    id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    admin_id   INT UNSIGNED  NOT NULL,
    token_hash VARCHAR(255)  NOT NULL,
    expires_at DATETIME      NOT NULL,
    created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_rt_admin (admin_id),
    CONSTRAINT fk_rt_admin
      FOREIGN KEY (admin_id) REFERENCES admins (id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // ─── Site Settings (singleton content blocks, stored as JSON) ──────────────
  `CREATE TABLE IF NOT EXISTS site_settings (
    setting_key VARCHAR(80) NOT NULL,
    value       JSON        NOT NULL,
    updated_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (setting_key)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

];

// ── Optional columns added to existing databases (image_url / video_url) ─────
const COLUMN_ADDITIONS = [
  ['gemstones',           'video_url', 'VARCHAR(512) NULL'],
  ['categories',          'image_url', 'VARCHAR(512) NULL'],
  ['categories',          'video_url', 'VARCHAR(512) NULL'],
  ['special_collections', 'video_url', 'VARCHAR(512) NULL'],
  ['gem_groups',          'image_url', 'VARCHAR(512) NULL'],
  ['gem_groups',          'video_url', 'VARCHAR(512) NULL'],
];

/** Add a column to an existing table if it is not present yet. */
async function ensureColumn(table, column, definition) {
  const [rows] = await pool.query(
    `SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column],
  );
  if (rows.length) return;
  await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  console.log('  +  %s.%s', table, column);
}

async function migrate() {
  await testConnection();
  const [rows] = await pool.query('SELECT DATABASE() AS db');
  console.log('🗄   Database:', rows[0].db);

  for (const sql of SQL_STATEMENTS) {
    // Extract table name from the CREATE statement for a helpful log line
    const match = sql.match(/CREATE TABLE IF NOT EXISTS `?(\w+)`?/i);
    const tableName = match ? match[1] : '?';
    try {
      await pool.query(sql);
      console.log('  ✔  %s', tableName);
    } catch (err) {
      console.error('  ✘  %s — %s', tableName, err.message);
      throw err;
    }
  }

  // Add optional media columns to pre-existing tables.
  console.log('\n🔧  Verifying optional media columns…');
  for (const [table, column, definition] of COLUMN_ADDITIONS) {
    await ensureColumn(table, column, definition);
  }

  console.log('\n✅  Migration complete — %d tables created/verified.', SQL_STATEMENTS.length);
  await pool.end();
}

migrate().catch((err) => {
  console.error('\n❌  Migration failed:', err.message);
  process.exit(1);
});
