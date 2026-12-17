import 'dotenv/config';

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}. Copy server/.env.example to server/.env.`);
  }
  return value;
}

const env = process.env.NODE_ENV || 'development';
const jwtSecret = required('JWT_SECRET');
if (env === 'production' && (jwtSecret.length < 32 || jwtSecret.startsWith('change-me'))) {
  throw new Error('JWT_SECRET must be a long random string in production.');
}

export const config = {
  env,
  port: Number(process.env.PORT) || 4000,
  // Comma-separated list, e.g. "http://localhost:5173,https://safevenue.vercel.app"
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((o) => o.trim()).filter(Boolean),
  redisUrl: process.env.REDIS_URL || '',
  dbPoolMax: Number(process.env.DB_POOL_MAX) || 10,
  cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS) || 30,
  instanceId: process.env.INSTANCE_ID || process.env.RENDER_INSTANCE_ID || process.env.HOSTNAME || 'local',
  databaseUrl: required('DATABASE_URL'),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 10,
  storageDriver: process.env.STORAGE_DRIVER || 'local',
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 5,
  loginRateLimit: Number(process.env.LOGIN_RATE_LIMIT_PER_15MIN) || 10,
  bookingRateLimit: Number(process.env.BOOKING_RATE_LIMIT_PER_HOUR) || 20,
  apiRateLimit: Number(process.env.API_RATE_LIMIT_PER_MIN) || 600,
};
