import { Router } from 'express';
import crypto from 'node:crypto';
import { query } from '../lib/db.js';
import { asyncHandler, badRequest, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { bookingLimiter } from '../middleware/rateLimit.js';
import { paymentSchema } from '../lib/schemas.js';

const router = Router();

// POST /api/payments/mock — MOCK ONLY. Records a 20% advance against an accepted booking.
// No money moves and no real gateway is called. "simulate: failure" lets you test the error path.
router.post('/mock', requireAuth('customer'), bookingLimiter, validate(paymentSchema), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT b.id, b.customer_id, b.status, b.estimated_total,
            (SELECT COALESCE(SUM(amount), 0) FROM payments p WHERE p.booking_id = b.id AND p.status = 'succeeded')::int AS paid
     FROM bookings b WHERE b.id = $1`, [req.body.bookingId]);
  const b = rows[0];
  if (!b || b.customer_id !== req.user.id) throw notFound('Booking not found.');
  if (b.status !== 'accepted') throw badRequest('You can pay the advance once the venue accepts your booking.');
  const due = Math.round(b.estimated_total * 0.2) - b.paid;
  if (due <= 0) throw badRequest('The advance for this booking is already paid.');

  const status = req.body.simulate === 'failure' ? 'failed' : 'succeeded';
  const reference = `MOCK-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const ins = await query(
    `INSERT INTO payments (booking_id, amount, status, provider, reference) VALUES ($1, $2, $3, 'mock', $4)
     RETURNING id, amount, status, provider, reference, created_at`,
    [b.id, due, status, reference]);
  if (status === 'failed') {
    return res.status(402).json({ payment: ins.rows[0], error: 'Mock payment failed (simulated). No money was charged.' });
  }
  res.status(201).json({ payment: ins.rows[0], message: 'Mock payment recorded. No real money was charged.' });
}));

export default router;
