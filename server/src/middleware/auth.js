import jwt from 'jsonwebtoken';
import { config } from '../lib/config.js';
import { query } from '../lib/db.js';
import { forbidden, unauthorized } from '../lib/errors.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

async function loadUser(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw unauthorized('Your session has expired. Please log in again.');
  }
  // Re-read the user so role changes / deletions take effect immediately
  const { rows } = await query('SELECT id, name, email, role FROM users WHERE id = $1', [payload.sub]);
  if (!rows[0]) throw unauthorized('Account not found. Please log in again.');
  return rows[0];
}

// Requires a valid token. Optionally restricts to roles.
export function requireAuth(...roles) {
  return async (req, res, next) => {
    try {
      const user = await loadUser(req);
      if (!user) throw unauthorized();
      if (roles.length && !roles.includes(user.role)) throw forbidden();
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

// Attaches req.user if a valid token is present, but does not require one.
export async function optionalAuth(req, res, next) {
  try {
    req.user = await loadUser(req);
    next();
  } catch {
    req.user = null;
    next();
  }
}
