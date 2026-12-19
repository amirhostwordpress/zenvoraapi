'use strict';

require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host:               process.env.DB_HOST,
  port:               parseInt(process.env.DB_PORT || '3306', 10),
  database:           process.env.DB_NAME,
  user:               process.env.DB_USER,
  password:           process.env.DB_PASS,
  waitForConnections: true,
  connectionLimit:    parseInt(process.env.DB_POOL_MAX || '10', 10),
  queueLimit:         0,
  enableKeepAlive:    true,
  keepAliveInitialDelay: 10000,
  timezone:           '+00:00',
  charset:            'utf8mb4',
});

/** Verify the pool can reach the database on startup. */
async function testConnection() {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.query('SELECT 1');
    console.log('✅  MySQL connected to %s:%s/%s',
      process.env.DB_HOST, process.env.DB_PORT, process.env.DB_NAME);
  } catch (err) {
    console.error('❌  MySQL connection failed:', err.message);
    throw err;
  } finally {
    if (conn) conn.release();
  }
}

module.exports = { pool, testConnection };
