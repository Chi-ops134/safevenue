import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../lib/db.js';
import { asyncHandler, badRequest, conflict, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { imageUpload } from '../middleware/upload.js';
import { storage } from '../lib/storage.js';
import {
  venueSchema, availabilitySchema, availabilityUpdateSchema, ownerSafetySchema, bookingDecisionSchema,
  idParam, isoDate, SAFETY_CHECK_TYPES,
} from '../lib/schemas.js';
import { buildSafetyChecklist } from '../lib/serializers.js';
import { SAFETY_DISCLAIMER } from '../lib/catalog.js';
import { BOOKING_SELECT, BOOKING_JOINS } from './bookings.js';

const router = Router();
router.use(requireAuth('owner'));

async function ownVenue(id, ownerId) {
  const { rows } = await query('SELECT * FROM venues WHERE id = $1 AND owner_id = $2', [id, ownerId]);
  if (!rows[0]) throw notFound('Venue not found.');
  return rows[0];
}

async function saveVenueRelations(client, venueId, { eventTypeIds, amenities }) {
  await client.query('DELETE FROM venue_event_types WHERE venue_id = $1', [venueId]);
  await client.query(
    `INSERT INTO venue_event_types (venue_id, event_type_id)
     SELECT $1, et.id FROM event_types et WHERE et.id = ANY($2::int[])`,
    [venueId, eventTypeIds],
  );
  await client.query('DELETE FROM venue_amenities WHERE venue_id = $1', [venueId]);
  const unique = [...new Set(amenities)];
  if (unique.length) {
    await client.query(
      'INSERT INTO venue_amenities (venue_id, name) SELECT $1, unnest($2::text[])', [venueId, unique]);
  }
}

// GET /api/owner/venues
router.get('/venues', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT v.id, v.name, v.city, v.area, v.status, v.rejection_reason, v.capacity_max, v.price_per_head,
            (SELECT url FROM venue_images i WHERE i.venue_id = v.id ORDER BY sort_order, id LIMIT 1) AS cover_url,
            (SELECT COUNT(*) FROM bookings b WHERE b.venue_id = v.id AND b.status = 'pending') AS pending_requests,
            (SELECT COUNT(*) FROM safety_checks s WHERE s.venue_id = v.id AND s.status = 'verified') AS verified_checks
     FROM venues v WHERE v.owner_id = $1 ORDER BY v.created_at DESC`,
    [req.user.id],
  );
  res.json({
    items: rows.map((r) => ({
      id: r.id, name: r.name, city: r.city, area: r.area, status: r.status, rejectionReason: r.rejection_reason,
      capacityMax: r.capacity_max, pricePerHead: r.price_per_head, coverUrl: r.cover_url,
      pendingRequests: Number(r.pending_requests), verifiedChecks: Number(r.verified_checks),
    })),
  });
}));

// POST /api/owner/venues — new listings start as "pending" until an admin approves them
router.post('/venues', validate(venueSchema), asyncHandler(async (req, res) => {
  const d = req.body;
  const id = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO venues (owner_id, name, description, city, area, address, capacity_min, capacity_max,
                           price_per_head, food_type, has_parking, setting, contact_phone)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
      [req.user.id, d.name, d.description, d.city, d.area || null, d.address, d.capacityMin, d.capacityMax,
        d.pricePerHead, d.foodType, d.hasParking, d.setting, d.contactPhone],
    );
    await saveVenueRelations(client, rows[0].id, d);
    return rows[0].id;
  });
  res.status(201).json({ id, status: 'pending' });
}));

// GET /api/owner/venues/:id — everything the owner needs to manage a listing
router.get('/venues/:id', validate(idParam, 'params'), asyncHandler(async (req, res) => {
  const v = await ownVenue(req.params.id, req.user.id);
  const [images, amenities, eventTypes, safety] = await Promise.all([
    query('SELECT id, url, caption FROM venue_images WHERE venue_id = $1 ORDER BY sort_order, id', [v.id]),
    query('SELECT name FROM venue_amenities WHERE venue_id = $1 ORDER BY name', [v.id]),
    query('SELECT event_type_id FROM venue_event_types WHERE venue_id = $1', [v.id]),
    query('SELECT * FROM safety_checks WHERE venue_id = $1', [v.id]),
  ]);
  res.json({
    venue: {
      id: v.id, name: v.name, description: v.description, city: v.city, area: v.area || '', address: v.address,
      capacityMin: v.capacity_min, capacityMax: v.capacity_max, pricePerHead: v.price_per_head,
      foodType: v.food_type, hasParking: v.has_parking, setting: v.setting, contactPhone: v.contact_phone,
      status: v.status, rejectionReason: v.rejection_reason,
      images: images.rows,
      amenities: amenities.rows.map((a) => a.name),
      eventTypeIds: eventTypes.rows.map((e) => e.event_type_id),
    },
    safety: { disclaimer: SAFETY_DISCLAIMER, checks: buildSafetyChecklist(safety.rows) },
  });
}));

// PUT /api/owner/venues/:id — edit; a rejected listing is resubmitted for review
router.put('/venues/:id', validate(idParam, 'params'), validate(venueSchema), asyncHandler(async (req, res) => {
  const v = await ownVenue(req.params.id, req.user.id);
  const d = req.body;
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE venues SET name=$2, description=$3, city=$4, area=$5, address=$6, capacity_min=$7, capacity_max=$8,
              price_per_head=$9, food_type=$10, has_parking=$11, setting=$12, contact_phone=$13,
              status = CASE WHEN status = 'rejected' THEN 'pending' ELSE status END,
              rejection_reason = CASE WHEN status = 'rejected' THEN NULL ELSE rejection_reason END,
              updated_at = now()
       WHERE id = $1`,
      [v.id, d.name, d.description, d.city, d.area || null, d.address, d.capacityMin, d.capacityMax,
        d.pricePerHead, d.foodType, d.hasParking, d.setting, d.contactPhone],
    );
    await saveVenueRelations(client, v.id, d);
  });
  res.json({ ok: true });
}));

// POST /api/owner/venues/:id/images — multipart field "images" (up to 6 files)
router.post('/venues/:id/images', validate(idParam, 'params'), imageUpload.array('images', 6),
  asyncHandler(async (req, res) => {
    const v = await ownVenue(req.params.id, req.user.id);
    if (!req.files?.length) throw badRequest('Choose at least one image.');
    const { rows: countRows } = await query('SELECT COUNT(*)::int AS n FROM venue_images WHERE venue_id = $1', [v.id]);
    if (countRows[0].n + req.files.length > 20) throw badRequest('A venue can have at most 20 photos.');
    const saved = [];
    for (const [i, file] of req.files.entries()) {
      const { url } = await storage.save(file, `venues/${v.id}`);
      const { rows } = await query(
        'INSERT INTO venue_images (venue_id, url, sort_order) VALUES ($1, $2, $3) RETURNING id, url, caption',
        [v.id, url, countRows[0].n + i],
      );
      saved.push(rows[0]);
    }
    res.status(201).json({ items: saved });
  }));

// DELETE /api/owner/venues/:id/images/:imageId
router.delete('/venues/:id/images/:imageId', validate(idParam.extend({ imageId: idParam.shape.id }), 'params'),
  asyncHandler(async (req, res) => {
    const v = await ownVenue(req.params.id, req.user.id);
    const { rows } = await query(
      'DELETE FROM venue_images WHERE id = $1 AND venue_id = $2 RETURNING url', [req.params.imageId, v.id]);
    if (!rows[0]) throw notFound('Image not found.');
    await storage.remove(rows[0].url);
    res.json({ ok: true });
  }));

// PUT /api/owner/venues/:id/safety/:type — the owner can claim a check or mark it unavailable.
// Owners can never set "verified". Changing a verified check removes the verification.
router.put('/venues/:id/safety/:type',
  validate(z.object({ id: idParam.shape.id, type: z.enum(SAFETY_CHECK_TYPES) }), 'params'),
  validate(ownerSafetySchema),
  asyncHandler(async (req, res) => {
    const v = await ownVenue(req.params.id, req.user.id);
    await query(
      `INSERT INTO safety_checks (venue_id, check_type, status, owner_note, claimed_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (venue_id, check_type) DO UPDATE SET
         status = EXCLUDED.status, owner_note = EXCLUDED.owner_note, claimed_at = now(),
         verified_at = NULL, verified_by = NULL, verification_method = NULL, evidence_note = NULL,
         updated_at = now()`,
      [v.id, req.params.type, req.body.status, req.body.ownerNote || null],
    );
    res.json({ ok: true });
  }));

const rangeSchema = z.object({ from: isoDate, to: isoDate });

// GET /api/owner/venues/:id/availability?from&to — owner view includes booking ids
router.get('/venues/:id/availability', validate(idParam, 'params'), validate(rangeSchema, 'query'),
  asyncHandler(async (req, res) => {
    const v = await ownVenue(req.params.id, req.user.id);
    const { rows } = await query(
      `SELECT id, date, slot, status, booking_id FROM availability
       WHERE venue_id = $1 AND date BETWEEN $2 AND $3
       ORDER BY date, CASE slot WHEN 'morning' THEN 1 WHEN 'afternoon' THEN 2 ELSE 3 END`,
      [v.id, req.validQuery.from, req.validQuery.to],
    );
    res.json({ slots: rows.map((r) => ({ id: r.id, date: r.date, slot: r.slot, status: r.status, bookingId: r.booking_id })) });
  }));

// POST /api/owner/venues/:id/availability — open slots for a date range (existing slots are left alone)
router.post('/venues/:id/availability', validate(idParam, 'params'), validate(availabilitySchema),
  asyncHandler(async (req, res) => {
    const v = await ownVenue(req.params.id, req.user.id);
    const { from, to, slots, weekdays } = req.body;
    const today = new Date().toISOString().slice(0, 10);
    if (from < today) throw badRequest('Slots cannot start in the past.');
    const days = (Date.parse(to) - Date.parse(from)) / 86400000;
    if (days > 366) throw badRequest('You can open at most one year of slots at a time.');
    const { rowCount } = await query(
      `INSERT INTO availability (venue_id, date, slot)
       SELECT $1, d::date, s FROM generate_series($2::date, $3::date, interval '1 day') d
       CROSS JOIN unnest($4::text[]) s
       WHERE $5::int[] IS NULL OR EXTRACT(DOW FROM d)::int = ANY($5::int[])
       ON CONFLICT (venue_id, date, slot) DO NOTHING`,
      [v.id, from, to, slots, weekdays?.length ? weekdays : null],
    );
    res.status(201).json({ created: rowCount });
  }));

async function ownSlot(slotId, ownerId) {
  const { rows } = await query(
    `SELECT a.* FROM availability a JOIN venues v ON v.id = a.venue_id WHERE a.id = $1 AND v.owner_id = $2`,
    [slotId, ownerId]);
  if (!rows[0]) throw notFound('Slot not found.');
  return rows[0];
}

// PATCH /api/owner/availability/:id — block or reopen a slot (booked slots cannot be changed here)
router.patch('/availability/:id', validate(idParam, 'params'), validate(availabilityUpdateSchema),
  asyncHandler(async (req, res) => {
    const slot = await ownSlot(req.params.id, req.user.id);
    if (slot.status === 'booked') throw conflict('This slot is booked. Handle it from the booking instead.');
    await query('UPDATE availability SET status = $2 WHERE id = $1', [slot.id, req.body.status]);
    res.json({ ok: true });
  }));

// DELETE /api/owner/availability/:id
router.delete('/availability/:id', validate(idParam, 'params'), asyncHandler(async (req, res) => {
  const slot = await ownSlot(req.params.id, req.user.id);
  if (slot.status === 'booked') throw conflict('A booked slot cannot be removed.');
  const { rowCount } = await query(
    `SELECT 1 FROM bookings WHERE availability_id = $1 AND status = 'pending'`, [slot.id]);
  if (rowCount) throw conflict('There are pending requests for this slot. Respond to them first.');
  await query('DELETE FROM availability WHERE id = $1', [slot.id]);
  res.json({ ok: true });
}));

// GET /api/owner/bookings?status=pending
router.get('/bookings', validate(z.object({
  status: z.enum(['pending', 'accepted', 'rejected', 'completed', 'cancelled']).optional(),
}), 'query'), asyncHandler(async (req, res) => {
  const params = [req.user.id];
  let filter = '';
  if (req.validQuery.status) {
    params.push(req.validQuery.status);
    filter = 'AND b.status = $2';
  }
  const { rows } = await query(
    `SELECT ${BOOKING_SELECT}, c.name AS customer_name
     FROM bookings b ${BOOKING_JOINS} JOIN users c ON c.id = b.customer_id
     WHERE v.owner_id = $1 ${filter}
     ORDER BY CASE b.status WHEN 'pending' THEN 0 ELSE 1 END, b.event_date ASC, b.id`,
    params,
  );
  res.json({
    items: rows.map((r) => ({
      id: r.id, status: r.status, statusReason: r.status_reason, eventDate: r.event_date, slot: r.slot,
      guestCount: r.guest_count, menuPreference: r.menu_preference, addOns: r.add_ons, notes: r.notes,
      estimatedTotal: r.estimated_total, createdAt: r.created_at,
      eventType: r.event_type_name,
      venue: { id: r.venue_id, name: r.venue_name },
      customerFirstName: r.customer_name.split(' ')[0],
    })),
  });
}));

// POST /api/owner/bookings/:id/decision — accept, reject (with reason) or mark completed
router.post('/bookings/:id/decision', validate(idParam, 'params'), validate(bookingDecisionSchema),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT b.* FROM bookings b JOIN venues v ON v.id = b.venue_id
         WHERE b.id = $1 AND v.owner_id = $2 FOR UPDATE OF b`,
        [req.params.id, req.user.id],
      );
      const b = rows[0];
      if (!b) throw notFound('Booking not found.');
      const { action } = req.body;

      if (action === 'reject') {
        if (b.status !== 'pending') throw badRequest('Only pending requests can be rejected.');
        await client.query(
          `UPDATE bookings SET status = 'rejected', status_reason = $2, updated_at = now() WHERE id = $1`,
          [b.id, req.body.reason]);
        return { status: 'rejected' };
      }

      if (action === 'accept') {
        if (b.status !== 'pending') throw badRequest('Only pending requests can be accepted.');
        // Atomically claim the slot. If another request already took it, nothing is updated.
        const claim = await client.query(
          `UPDATE availability SET status = 'booked', booking_id = $1
           WHERE venue_id = $2 AND date = $3 AND slot = $4 AND status = 'open' RETURNING id`,
          [b.id, b.venue_id, b.event_date, b.slot]);
        if (!claim.rowCount) throw conflict('This slot is no longer open (already booked or blocked).');
        await client.query(
          `UPDATE bookings SET status = 'accepted', status_reason = NULL, availability_id = $2, updated_at = now()
           WHERE id = $1`, [b.id, claim.rows[0].id]);
        // Other pending requests for the same slot can no longer be honoured
        const auto = await client.query(
          `UPDATE bookings SET status = 'rejected', status_reason = 'This slot was booked by another guest.', updated_at = now()
           WHERE venue_id = $1 AND event_date = $2 AND slot = $3 AND status = 'pending' AND id <> $4`,
          [b.venue_id, b.event_date, b.slot, b.id]);
        return { status: 'accepted', autoRejected: auto.rowCount };
      }

      // complete
      if (b.status !== 'accepted') throw badRequest('Only accepted bookings can be marked completed.');
      const today = new Date().toISOString().slice(0, 10);
      if (b.event_date > today) throw badRequest('A booking can be marked completed on or after the event date.');
      await client.query(`UPDATE bookings SET status = 'completed', updated_at = now() WHERE id = $1`, [b.id]);
      return { status: 'completed' };
    });
    res.json(result);
  }));

export default router;
