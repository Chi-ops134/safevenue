import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { config } from '../lib/config.js';
import { redis } from '../lib/redis.js';

const handler = (req, res, next, options) =>
  res.status(options.statusCode).json({ error: options.message });

// With Redis, counters are shared across every API instance behind the load balancer,
// so a client cannot dodge the limit by landing on a different instance.
const store = (prefix) => (redis
  ? new RedisStore({ prefix: `sv:rl:${prefix}:`, sendCommand: (...args) => redis.call(...args) })
  : undefined);

// If Redis is briefly unavailable, let requests through rather than failing them.
const base = { standardHeaders: 'draft-7', legacyHeaders: false, handler, passOnStoreError: true };

export const loginLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: config.loginRateLimit,
  skipSuccessfulRequests: true,
  message: 'Too many login attempts. Please wait 15 minutes and try again.',
  store: store('login'),
});

export const bookingLimiter = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: config.bookingRateLimit,
  message: 'Too many booking requests. Please try again in an hour.',
  store: store('booking'),
});

export const apiLimiter = rateLimit({
  ...base,
  windowMs: 60 * 1000,
  limit: config.apiRateLimit,
  message: 'Too many requests. Please slow down.',
  store: store('api'),
});
