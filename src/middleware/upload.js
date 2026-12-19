'use strict';

/**
 * Multer middleware — buffers files to a local temp directory, then the
 * route handler pushes them to FTP via src/utils/ftp.js.
 *
 * Usage in routes:
 *   const { uploadSingle, uploadMedia } = require('../middleware/upload');
 *   router.post('/upload', uploadSingle('file'), handler);
 */

require('dotenv').config();
const multer = require('multer');
const path   = require('path');
const fs     = require('fs');
const { v4: uuidv4 } = require('uuid');

const TEMP_DIR = path.resolve(process.env.UPLOAD_TEMP_DIR || './tmp/uploads');

// Ensure the temp directory exists on startup.
if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

/** Allowed MIME types by category. */
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif',
]);
const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4', 'video/webm', 'video/ogg',
]);
const ALLOWED_ALL_TYPES = new Set([
  ...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES,
]);

/** 50 MB limit for videos, 10 MB for images. */
const IMAGE_SIZE_LIMIT = 10 * 1024 * 1024;
const VIDEO_SIZE_LIMIT = 50 * 1024 * 1024;
const GENERAL_SIZE_LIMIT = VIDEO_SIZE_LIMIT;

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, TEMP_DIR),
  filename:    (_req, file, cb) => {
    const ext  = path.extname(file.originalname).toLowerCase();
    const uuid = uuidv4();
    cb(null, `${uuid}${ext}`);
  },
});

function makeFilter(allowedSet) {
  return (_req, file, cb) => {
    if (allowedSet.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE',
        `File type "${file.mimetype}" is not allowed.`));
    }
  };
}

/** Accept a single image. Field name is configurable (default: 'image'). */
const uploadImage = (fieldName = 'image') =>
  multer({
    storage,
    limits:      { fileSize: IMAGE_SIZE_LIMIT },
    fileFilter:  makeFilter(ALLOWED_IMAGE_TYPES),
  }).single(fieldName);

/** Accept a single video. */
const uploadVideo = (fieldName = 'video') =>
  multer({
    storage,
    limits:      { fileSize: VIDEO_SIZE_LIMIT },
    fileFilter:  makeFilter(ALLOWED_VIDEO_TYPES),
  }).single(fieldName);

/** Accept a single file of any supported type. */
const uploadSingle = (fieldName = 'file') =>
  multer({
    storage,
    limits:      { fileSize: GENERAL_SIZE_LIMIT },
    fileFilter:  makeFilter(ALLOWED_ALL_TYPES),
  }).single(fieldName);

/** Accept up to `max` mixed files in a 'files' array field. */
const uploadMedia = (max = 5) =>
  multer({
    storage,
    limits:      { fileSize: GENERAL_SIZE_LIMIT },
    fileFilter:  makeFilter(ALLOWED_ALL_TYPES),
  }).array('files', max);

/** Express error handler for multer errors — call after the multer middleware. */
function handleMulterError(err, _req, res, next) {
  if (err instanceof multer.MulterError) {
    const messages = {
      LIMIT_FILE_SIZE:       'File is too large.',
      LIMIT_UNEXPECTED_FILE: err.message || 'Unexpected file field.',
      LIMIT_FILE_COUNT:      'Too many files.',
    };
    return res.status(400).json({
      success: false,
      error:   messages[err.code] || err.message,
    });
  }
  next(err);
}

module.exports = { uploadImage, uploadVideo, uploadSingle, uploadMedia, handleMulterError, TEMP_DIR };
