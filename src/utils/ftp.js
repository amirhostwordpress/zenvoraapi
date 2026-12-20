'use strict';

/**
 * FTP utility — wraps basic-ftp to upload, delete and list media files.
 * A fresh FTP client is created per operation so there are no long-lived
 * connections that time out between requests.
 */

require('dotenv').config();
const ftp  = require('basic-ftp');
const path = require('path');
const fs   = require('fs');

const FTP_CONFIG = {
  host:     process.env.FTP_HOST,
  port:     parseInt(process.env.FTP_PORT || '21', 10),
  user:     process.env.FTP_USER,
  password: process.env.FTP_PASS,
  secure:   process.env.FTP_SECURE === 'true',
};

// Normalise to a single trailing-less base so joining never yields '//'.
const REMOTE_BASE = (process.env.FTP_REMOTE_DIR || '/public_html/assets/uploads').replace(/\/+$/, '') || '/';
const PUBLIC_BASE = (process.env.FTP_PUBLIC_BASE_URL || 'https://zenvoragems.com/assets/uploads').replace(/\/+$/, '');

/** Join path segments and collapse duplicate slashes (keeps a single leading '/'). */
function joinRemote(...segments) {
  return segments
    .filter((s) => s !== '' && s != null)
    .join('/')
    .replace(/\/{2,}/g, '/');
}

/** Open a connected FTP client. Caller must call client.close() when done. */
async function openClient() {
  const client = new ftp.Client();
  client.ftp.verbose = process.env.NODE_ENV === 'development';
  await client.access(FTP_CONFIG);
  return client;
}

/**
 * Upload a local file to the FTP server.
 *
 * @param {string} localPath   Absolute path to the temp file on disk.
 * @param {string} remoteFile  File name (not path) to store under REMOTE_BASE.
 * @param {string} [subDir]    Optional sub-directory under REMOTE_BASE (e.g. 'gemstones').
 * @returns {Promise<{ ftpPath: string, publicUrl: string }>}
 */
async function uploadFile(localPath, remoteFile, subDir = '') {
  const remoteDir  = joinRemote(REMOTE_BASE, subDir);
  const remotePath = joinRemote(remoteDir, remoteFile);
  const publicUrl  = subDir
    ? `${PUBLIC_BASE}/${subDir}/${remoteFile}`
    : `${PUBLIC_BASE}/${remoteFile}`;

  const client = await openClient();
  try {
    await client.ensureDir(remoteDir);
    await client.uploadFrom(localPath, remotePath);
    return { ftpPath: remotePath, publicUrl };
  } finally {
    client.close();
  }
}

/**
 * Delete a file from the FTP server by its remote path.
 *
 * @param {string} ftpPath  Full remote path as stored in the media table.
 */
async function deleteFile(ftpPath) {
  const client = await openClient();
  try {
    await client.remove(ftpPath);
  } catch (err) {
    // Log but don't throw — the DB record should still be removed.
    console.warn('FTP deleteFile warning:', err.message);
  } finally {
    client.close();
  }
}

/**
 * List files in a remote directory.
 *
 * @param {string} [subDir]  Sub-directory under REMOTE_BASE.
 * @returns {Promise<import('basic-ftp').FileInfo[]>}
 */
async function listFiles(subDir = '') {
  const remoteDir = joinRemote(REMOTE_BASE, subDir);
  const client = await openClient();
  try {
    return await client.list(remoteDir);
  } finally {
    client.close();
  }
}

/**
 * Remove a local temp file silently (called after successful FTP upload).
 *
 * @param {string} localPath
 */
function cleanupTemp(localPath) {
  fs.unlink(localPath, (err) => {
    if (err) console.warn('Temp cleanup warning:', err.message);
  });
}

module.exports = { uploadFile, deleteFile, listFiles, cleanupTemp, PUBLIC_BASE, REMOTE_BASE };
