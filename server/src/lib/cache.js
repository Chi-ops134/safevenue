// Tiny read-through cache for hot, public, read-only endpoints (catalog data, venue search).
// Uses Redis when available so all API instances share it; otherwise an in-process LRU-ish Map.
import { redis } from './redis.js';
import { config } from './config.js';

const memory = new Map();
const MAX_MEMORY_ENTRIES = 500;
const PREFIX = 'sv:cache:';

async function get(key) {
  if (redis?.status === 'ready') {
    const raw = await redis.get(PREFIX + key).catch(() => null);
    return raw ? JSON.parse(raw) : undefined;
  }
  const hit = memory.get(key);
  if (!hit) return undefined;
  if (hit.expires < Date.now()) { memory.delete(key); return undefined; }
  return hit.value;
}

async function set(key, value, ttlSeconds) {
  if (redis?.status === 'ready') {
    await redis.set(PREFIX + key, JSON.stringify(value), 'EX', ttlSeconds).catch(() => {});
    return;
  }
  if (memory.size >= MAX_MEMORY_ENTRIES) memory.delete(memory.keys().next().value);
  memory.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
}

// Express middleware: caches the JSON body of successful GET responses for `ttl` seconds.
export function cacheResponse(ttl = config.cacheTtlSeconds) {
  return async (req, res, next) => {
    if (req.method !== 'GET' || req.headers.authorization) return next();
    const key = req.originalUrl;
    try {
      const cached = await get(key);
      if (cached !== undefined) {
        res.set('X-Cache', 'HIT');
        return res.json(cached);
      }
    } catch { /* cache problems must never break the request */ }
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode === 200) set(key, body, ttl).catch(() => {});
      res.set('X-Cache', 'MISS');
      return originalJson(body);
    };
    next();
  };
}

export async function clearCache() {
  memory.clear();
  if (redis?.status === 'ready') {
    const keys = await redis.keys(`${PREFIX}*`);
    if (keys.length) await redis.del(keys);
  }
}
