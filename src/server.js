'use strict';

require('dotenv').config();
const { testConnection, pool } = require('./db/connection');
const app = require('./app');

const PORT = parseInt(process.env.PORT || '4000', 10);

async function start() {
  // Verify DB connectivity before accepting traffic
  await testConnection();

  const server = app.listen(PORT, () => {
    console.log(`🚀  Zenvora Gems API running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
    console.log(`    Health: http://localhost:${PORT}/health`);
  });

  // ── Graceful shutdown ───────────────────────────────────────────────────────
  async function shutdown(signal) {
    console.log(`\n${signal} received — shutting down gracefully…`);
    server.close(async () => {
      await pool.end();
      console.log('✅  Server and DB pool closed.');
      process.exit(0);
    });
    // Force exit after 10 s if graceful close stalls
    setTimeout(() => { console.error('Force exit.'); process.exit(1); }, 10_000);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled rejection:', reason);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
