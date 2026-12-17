// Optional Redis connection. When REDIS_URL is set, rate limits and the response cache are
// shared by every API instance behind the load balancer. Without it, each instance keeps
// its own in-memory state, which is fine for a single instance in development.
import { Redis } from 'ioredis';
import { config } from './config.js';

export const redis = config.redisUrl
  ? new Redis(config.redisUrl, { maxRetriesPerRequest: 2 })
  : null;

if (redis) {
  redis.on('error', (err) => console.error(`[redis] ${err.message}`));
}

export async function redisHealthy() {
  if (!redis) return 'disabled';
  try {
    return (await redis.ping()) === 'PONG' ? 'ok' : 'down';
  } catch {
    return 'down';
  }
}
