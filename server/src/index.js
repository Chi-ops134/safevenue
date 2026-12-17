import { createApp } from './app.js';
import { config } from './lib/config.js';
import { pool } from './lib/db.js';
import { redis } from './lib/redis.js';

const app = createApp();

async function start() {
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    console.error('Could not connect to PostgreSQL. Check DATABASE_URL in server/.env and that the database is running.');
    console.error(err.message);
    process.exit(1);
  }
  const server = app.listen(config.port, () => {
    console.log(`SafeVenue API [${config.instanceId}] on http://localhost:${config.port}`
      + ` · CORS: ${config.clientOrigins.join(', ')} · Redis: ${redis ? 'on' : 'off (in-memory)'}`);
  });
  // Keep-alive slightly longer than typical load balancer idle timeouts to avoid 502s
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;

  // Graceful shutdown: stop taking new connections, finish in-flight requests, close pools
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down…`);
    server.close(async () => {
      await pool.end().catch(() => {});
      await redis?.quit().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start();
