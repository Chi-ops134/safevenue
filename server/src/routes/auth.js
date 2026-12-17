import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../lib/db.js';
import { config } from '../lib/config.js';
import { asyncHandler, conflict, unauthorized } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { loginLimiter } from '../middleware/rateLimit.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { registerSchema, loginSchema } from '../lib/schemas.js';

const router = Router();

// Used to keep login timing similar whether or not the email exists
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', config.bcryptRounds);

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

router.post('/register', loginLimiter, validate(registerSchema), asyncHandler(async (req, res) => {
  const { name, email, phone, password, role } = req.body;
  const existing = await query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (existing.rowCount) throw conflict('An account with this email already exists.');
  const hash = await bcrypt.hash(password, config.bcryptRounds);
  const { rows } = await query(
    `INSERT INTO users (name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, role`,
    [name, email, phone || null, hash, role],
  );
  res.status(201).json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
}));

router.post('/login', loginLimiter, validate(loginSchema), asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { rows } = await query('SELECT id, name, email, role, password_hash FROM users WHERE email = $1', [email]);
  const user = rows[0];
  // Compare even when the user is missing so response time does not reveal which emails exist
  const ok = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
  if (!user || !ok) throw unauthorized('Email or password is incorrect.');
  res.json({ token: signToken(user), user: publicUser(user) });
}));

router.get('/me', requireAuth(), (req, res) => {
  res.json({ user: publicUser(req.user) });
});

export default router;
