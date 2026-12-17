import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './lib/config.js';
import { pool } from './lib/db.js';
import { redisHealthy } from './lib/redis.js';
import { cacheResponse, clearCache } from './lib/cache.js';
import { uploadRoot } from './lib/storage.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import authRoutes from './routes/auth.js';
import metaRoutes from './routes/meta.js';
import venueRoutes from './routes/venues.js';
import bookingRoutes from './routes/bookings.js';
import ownerRoutes from './routes/owner.js';
import vendorRoutes from './routes/vendors.js';
import reviewRoutes from './routes/reviews.js';
import paymentRoutes from './routes/payments.js';
import adminRoutes from './routes/admin.js';

// Photos shipped with the repo for the demo data (always present, even on hosts with an ephemeral disk)
const seedAssets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../seed-assets');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // One proxy hop in front of us (Nginx locally, or Render's load balancer) so req.ip is the real client
  app.set('trust proxy', 1);

  // Request id: reuse the load balancer's id if present so a request can be traced end to end
  app.use((req, res, next) => {
    req.id = req.get('x-request-id') || crypto.randomUUID();
    res.set('X-Request-Id', req.id);
    res.set('X-Served-By', config.instanceId);
    next();
  });

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin(origin, cb) {
      // Non-browser clients (curl, health checks) send no Origin header
      if (!origin || config.clientOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
  }));
  app.use(compression());
  // Any successful write may change cached public data, so drop the cache (simple and always correct)
  app.use((req, res, next) => {
    if (req.method !== 'GET') res.on('finish', () => { if (res.statusCode < 400) clearCache().catch(() => {}); });
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  if (config.env !== 'test') {
    morgan.token('id', (req) => req.id);
    app.use(morgan(config.env === 'production'
      ? ':id :remote-addr :method :url :status :res[content-length] - :response-time ms'
      : 'dev'));
  }

  app.use('/uploads', express.static(uploadRoot, { maxAge: '7d' }));
  app.use('/seed-assets', express.static(seedAssets, { maxAge: '30d', immutable: true }));

  // Liveness: the process is up. Readiness: it can reach its dependencies (used by the load balancer).
  app.get('/api/health', (req, res) => res.json({ ok: true, instance: config.instanceId }));
  app.get('/api/ready', async (req, res) => {
    const db = await pool.query('SELECT 1').then(() => 'ok', () => 'down');
    const cache = await redisHealthy();
    const ok = db === 'ok' && cache !== 'down';
    res.status(ok ? 200 : 503).json({ ok, db, redis: cache, instance: config.instanceId });
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/meta', cacheResponse(60), metaRoutes);
  app.use('/api/venues', venueRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/owner', ownerRoutes);
  app.use('/api/vendors', cacheResponse(), vendorRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
