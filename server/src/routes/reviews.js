import { Router } from 'express';
import { query } from '../lib/db.js';
import { asyncHandler, badRequest, conflict, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { reviewSchema } from '../lib/schemas.js';

const router = Router();

// POST /api/reviews — only the customer of a completed booking can review, once per booking
router.post('/', requireAuth('customer'), validate(reviewSchema), asyncHandler(async (req, res) => {
  const { bookingId, rating, body } = req.body;
  const { rows } = await query('SELECT id, customer_id, venue_id, status FROM bookings WHERE id = $1', [bookingId]);
  const b = rows[0];
  if (!b || b.customer_id !== req.user.id) throw notFound('Booking not found.');
  if (b.status !== 'completed') throw badRequest('You can review a venue after your event is completed.');
  const ins = await query(
    `INSERT INTO reviews (booking_id, venue_id, customer_id, rating, body) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (booking_id) DO NOTHING RETURNING id`,
    [b.id, b.venue_id, req.user.id, rating, body],
  );
  if (!ins.rowCount) throw conflict('You have already reviewed this booking.');
  res.status(201).json({ id: ins.rows[0].id });
}));

export default router;
