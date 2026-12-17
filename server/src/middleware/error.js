import multer from 'multer';
import { HttpError } from '../lib/errors.js';
import { config } from '../lib/config.js';

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Image is too large.' : err.message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }
  // Postgres constraint violations
  if (err.code === '23505') return res.status(409).json({ error: 'That already exists or the slot is already taken.' });
  if (err.code === '23514' || err.code === '23503') {
    return res.status(400).json({ error: 'That change breaks a data rule and was not saved.' });
  }
  console.error(err);
  res.status(500).json({ error: config.env === 'production' ? 'Something went wrong.' : err.message });
}

export function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Route not found.' });
}
