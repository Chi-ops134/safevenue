import { Router } from 'express';
import { query, withTransaction } from '../lib/db.js';
import { asyncHandler, badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { bookingLimiter } from '../middleware/rateLimit.js';
import {
  bookingSchema, cancelSchema, attachVendorSchema, disputeSchema, idParam,
} from '../lib/schemas.js';
import { ADD_ONS, estimateTotal } from '../lib/catalog.js';
import { vendorPublic, firstName } from '../lib/serializers.js';

const router = Router();

const CONTACT_VISIBLE = ['accepted', 'completed'];

function bookingRow(r) {
  return {
    id: r.id,
    status: r.status,
    statusReason: r.status_reason,
    eventDate: r.event_date,
    slot: r.slot,
    guestCount: r.guest_count,
    menuPreference: r.menu_preference,
    addOns: r.add_ons,
    notes: r.notes,
    estimatedTotal: r.estimated_total,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    eventType: r.event_type_name ? { id: r.event_type_id, name: r.event_type_name } : null,
    venue: { id: r.venue_id, name: r.venue_name, city: r.venue_city, area: r.venue_area },
  };
}

export const BOOKING_SELECT = `
  b.*, v.name AS venue_name, v.city AS venue_city, v.area AS venue_area,
  et.name AS event_type_name`;
export const BOOKING_JOINS = `
  JOIN venues v ON v.id = b.venue_id
  LEFT JOIN event_types et ON et.id = b.event_type_id`;

// POST /api/bookings — customer requests a booking for an open slot
router.post('/', requireAuth('customer'), bookingLimiter, validate(bookingSchema), asyncHandler(async (req, res) => {
  const b = req.body;
  const today = new Date().toISOString().slice(0, 10);
  if (b.date < today) throw badRequest('You cannot book a date in the past.');

  const { rows: vRows } = await query(
    `SELECT id, price_per_head, capacity_min, capacity_max, food_type, status FROM venues WHERE id = $1`, [b.venueId]);
  const venue = vRows[0];
  if (!venue || venue.status !== 'approved') throw notFound('Venue not found.');
  if (b.guestCount > venue.capacity_max) {
    throw badRequest(`This venue holds up to ${venue.capacity_max} guests.`);
  }
  if (venue.food_type !== 'both' && b.menuPreference !== venue.food_type) {
    throw badRequest(`This venue serves ${venue.food_type === 'veg' ? 'vegetarian' : 'non-vegetarian'} food only.`);
  }
  const { rowCount: hostsType } = await query(
    'SELECT 1 FROM venue_event_types WHERE venue_id = $1 AND event_type_id = $2', [venue.id, b.eventTypeId]);
  if (!hostsType) throw badRequest('This venue does not host that type of event.');

  const { rows: slotRows } = await query(
    'SELECT id, status FROM availability WHERE venue_id = $1 AND date = $2 AND slot = $3', [venue.id, b.date, b.slot]);
  const slot = slotRows[0];
  if (!slot) throw badRequest('The venue has not opened that slot for booking.');
  if (slot.status !== 'open') throw conflict('Sorry, that slot is no longer available.');

  const { rowCount: dup } = await query(
    `SELECT 1 FROM bookings WHERE customer_id = $1 AND availability_id = $2 AND status = 'pending'`,
    [req.user.id, slot.id]);
  if (dup) throw conflict('You already have a pending request for this slot.');

  const total = estimateTotal({ pricePerHead: venue.price_per_head, guestCount: b.guestCount, addOnCodes: b.addOns });
  const { rows } = await query(
    `INSERT INTO bookings (customer_id, venue_id, availability_id, event_type_id, event_date, slot, guest_count,
                           menu_preference, add_ons, notes, estimated_total)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [req.user.id, venue.id, slot.id, b.eventTypeId, b.date, b.slot, b.guestCount, b.menuPreference,
      JSON.stringify(b.addOns), b.notes || null, total],
  );
  res.status(201).json({ id: rows[0].id, status: 'pending', estimatedTotal: total });
}));

// GET /api/bookings/mine — customer dashboard
router.get('/mine', requireAuth('customer'), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT ${BOOKING_SELECT},
            EXISTS (SELECT 1 FROM reviews rv WHERE rv.booking_id = b.id) AS has_review,
            (SELECT COALESCE(SUM(amount), 0) FROM payments p WHERE p.booking_id = b.id AND p.status = 'succeeded') AS paid
     FROM bookings b ${BOOKING_JOINS}
     WHERE b.customer_id = $1 ORDER BY b.event_date DESC, b.id DESC`,
    [req.user.id],
  );
  res.json({
    items: rows.map((r) => ({ ...bookingRow(r), hasReview: r.has_review, paid: Number(r.paid) })),
  });
}));

export async function loadBookingForUser(id, user) {
  const { rows } = await query(
    `SELECT ${BOOKING_SELECT}, v.owner_id, v.contact_phone AS venue_phone, v.address AS venue_address,
            c.name AS customer_name, c.phone AS customer_phone
     FROM bookings b ${BOOKING_JOINS} JOIN users c ON c.id = b.customer_id
     WHERE b.id = $1`,
    [id],
  );
  const b = rows[0];
  if (!b) throw notFound('Booking not found.');
  const isCustomer = user.id === b.customer_id;
  const isOwner = user.id === b.owner_id;
  if (!isCustomer && !isOwner && user.role !== 'admin') throw notFound('Booking not found.');
  return { b, isCustomer, isOwner };
}

// GET /api/bookings/:id — detail for the customer, the venue owner, or an admin
router.get('/:id', requireAuth(), validate(idParam, 'params'), asyncHandler(async (req, res) => {
  const { b, isCustomer, isOwner } = await loadBookingForUser(req.params.id, req.user);
  const contactVisible = CONTACT_VISIBLE.includes(b.status);
  const [vendors, payments, review, disputes] = await Promise.all([
    query(`SELECT vb.id AS link_id, vb.notes AS link_notes, vd.* FROM vendor_bookings vb
           JOIN vendors vd ON vd.id = vb.vendor_id WHERE vb.booking_id = $1 ORDER BY vb.id`, [b.id]),
    query('SELECT id, amount, status, provider, reference, created_at FROM payments WHERE booking_id = $1 ORDER BY id', [b.id]),
    query('SELECT id, rating, body, is_hidden, created_at FROM reviews WHERE booking_id = $1', [b.id]),
    query('SELECT id, reason, status, resolution, created_at, resolved_at FROM disputes WHERE booking_id = $1 ORDER BY id', [b.id]),
  ]);
  const paid = payments.rows.filter((p) => p.status === 'succeeded').reduce((s, p) => s + p.amount, 0);
  res.json({
    booking: {
      ...bookingRow(b),
      addOnDetails: b.add_ons.map((code) => ADD_ONS.find((a) => a.code === code)).filter(Boolean),
      viewerRole: isCustomer ? 'customer' : isOwner ? 'owner' : 'admin',
      contactVisible,
      // Phone numbers are only revealed once the booking is accepted
      venueContact: contactVisible ? { phone: b.venue_phone, address: b.venue_address } : null,
      customer: {
        name: isCustomer || req.user.role === 'admin' ? b.customer_name : firstName(b.customer_name),
        phone: contactVisible && !isCustomer ? b.customer_phone : null,
      },
      vendors: vendors.rows.map((v) => ({
        ...vendorPublic(v),
        linkId: v.link_id,
        linkNotes: v.link_notes,
        phone: contactVisible ? v.phone : null,
      })),
      payments: payments.rows,
      paid,
      advanceDue: b.status === 'accepted' ? Math.max(0, Math.round(b.estimated_total * 0.2) - paid) : 0,
      review: review.rows[0] || null,
      canReview: isCustomer && b.status === 'completed' && review.rowCount === 0,
      disputes: disputes.rows,
    },
  });
}));

// POST /api/bookings/:id/cancel — customer cancels a pending or accepted booking
router.post('/:id/cancel', requireAuth('customer'), validate(idParam, 'params'), validate(cancelSchema),
  asyncHandler(async (req, res) => {
    await withTransaction(async (client) => {
      const { rows } = await client.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [req.params.id]);
      const b = rows[0];
      if (!b || b.customer_id !== req.user.id) throw notFound('Booking not found.');
      if (!['pending', 'accepted'].includes(b.status)) throw badRequest(`A ${b.status} booking cannot be cancelled.`);
      await client.query(
        `UPDATE bookings SET status = 'cancelled', status_reason = $2, updated_at = now() WHERE id = $1`,
        [b.id, req.body.reason || 'Cancelled by customer'],
      );
      // Free the slot again if this booking held it
      await client.query(
        `UPDATE availability SET status = 'open', booking_id = NULL WHERE booking_id = $1`, [b.id]);
    });
    res.json({ ok: true });
  }));

async function loadOwnBookingForEdit(id, user) {
  const { rows } = await query('SELECT * FROM bookings WHERE id = $1', [id]);
  const b = rows[0];
  if (!b || b.customer_id !== user.id) throw notFound('Booking not found.');
  if (!['pending', 'accepted'].includes(b.status)) throw badRequest('Vendors can only be changed on pending or accepted bookings.');
  return b;
}

// POST /api/bookings/:id/vendors — attach a vendor to a booking
router.post('/:id/vendors', requireAuth('customer'), validate(idParam, 'params'), validate(attachVendorSchema),
  asyncHandler(async (req, res) => {
    const b = await loadOwnBookingForEdit(req.params.id, req.user);
    const { rows } = await query('SELECT id FROM vendors WHERE id = $1', [req.body.vendorId]);
    if (!rows[0]) throw notFound('Vendor not found.');
    const ins = await query(
      `INSERT INTO vendor_bookings (booking_id, vendor_id, notes) VALUES ($1, $2, $3)
       ON CONFLICT (booking_id, vendor_id) DO NOTHING RETURNING id`,
      [b.id, req.body.vendorId, req.body.notes || null],
    );
    if (!ins.rowCount) throw conflict('That vendor is already attached to this booking.');
    res.status(201).json({ id: ins.rows[0].id });
  }));

// DELETE /api/bookings/:id/vendors/:vendorId
router.delete('/:id/vendors/:vendorId', requireAuth('customer'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const vendorId = Number(req.params.vendorId);
  if (!Number.isInteger(id) || !Number.isInteger(vendorId)) throw badRequest('Invalid id.');
  const b = await loadOwnBookingForEdit(id, req.user);
  await query('DELETE FROM vendor_bookings WHERE booking_id = $1 AND vendor_id = $2', [b.id, vendorId]);
  res.json({ ok: true });
}));

// POST /api/bookings/:id/disputes — customer or venue owner raises a dispute
router.post('/:id/disputes', requireAuth('customer', 'owner'), validate(idParam, 'params'), validate(disputeSchema),
  asyncHandler(async (req, res) => {
    const { b, isCustomer, isOwner } = await loadBookingForUser(req.params.id, req.user);
    if (!isCustomer && !isOwner) throw forbidden();
    if (b.status === 'pending') throw badRequest('Disputes can be raised once a booking has been responded to.');
    const { rows } = await query(
      'INSERT INTO disputes (booking_id, raised_by, reason) VALUES ($1, $2, $3) RETURNING id',
      [b.id, req.user.id, req.body.reason],
    );
    res.status(201).json({ id: rows[0].id });
  }));

export default router;
