import { Router } from 'express';
import { z } from 'zod';
import { query } from '../lib/db.js';
import { asyncHandler, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { optionalAuth } from '../middleware/auth.js';
import { cacheResponse } from '../lib/cache.js';
import { venueSearchSchema, idParam, isoDate } from '../lib/schemas.js';
import { buildSafetyChecklist, venueCard, firstName } from '../lib/serializers.js';
import { SAFETY_DISCLAIMER } from '../lib/catalog.js';

const router = Router();

// Shared SELECT for venue cards. Never selects contact_phone or owner email.
export const VENUE_CARD_SELECT = `
  v.id, v.name, v.city, v.area, v.capacity_min, v.capacity_max, v.price_per_head,
  v.food_type, v.has_parking, v.setting, v.is_featured,
  r.avg_rating, COALESCE(r.review_count, 0) AS review_count,
  (SELECT url FROM venue_images i WHERE i.venue_id = v.id ORDER BY i.sort_order, i.id LIMIT 1) AS cover_url,
  (SELECT COUNT(*) FROM safety_checks s WHERE s.venue_id = v.id AND s.status = 'verified') AS verified_checks,
  (SELECT COALESCE(json_agg(et.slug ORDER BY et.id), '[]'::json)
     FROM venue_event_types vet JOIN event_types et ON et.id = vet.event_type_id
    WHERE vet.venue_id = v.id) AS event_types`;

export const RATING_JOIN = `
  LEFT JOIN (
    SELECT venue_id, ROUND(AVG(rating)::numeric, 1) AS avg_rating, COUNT(*) AS review_count
    FROM reviews WHERE is_hidden = false GROUP BY venue_id
  ) r ON r.venue_id = v.id`;

const SORTS = {
  price_asc: 'v.price_per_head ASC, v.id',
  price_desc: 'v.price_per_head DESC, v.id',
  rating: 'r.avg_rating DESC NULLS LAST, review_count DESC, v.id',
  capacity: 'v.capacity_max DESC, v.id',
  newest: 'v.created_at DESC, v.id',
};

// GET /api/venues  — search with filters, sort and pagination
router.get('/', cacheResponse(20), validate(venueSearchSchema, 'query'), asyncHandler(async (req, res) => {
  const f = req.validQuery;
  const where = [`v.status = 'approved'`];
  const params = [];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };

  if (f.city) add('LOWER(v.city) = LOWER(?)', f.city);
  if (f.q) add('(v.name ILIKE ? OR v.area ILIKE ?)', `%${f.q}%`);
  if (f.eventType) {
    add(`EXISTS (SELECT 1 FROM venue_event_types vet JOIN event_types et ON et.id = vet.event_type_id
                 WHERE vet.venue_id = v.id AND et.slug = ?)`, f.eventType);
  }
  if (f.date) {
    add(`EXISTS (SELECT 1 FROM availability a WHERE a.venue_id = v.id AND a.date = ? AND a.status = 'open')`, f.date);
  }
  if (f.guests) add('v.capacity_max >= ?', f.guests);
  if (f.budget) add('v.price_per_head <= ?', f.budget);
  if (f.food) add(`v.food_type IN (?, 'both')`, f.food);
  if (f.parking !== undefined) add('v.has_parking = ?', f.parking);
  if (f.setting) add(`v.setting IN (?, 'both')`, f.setting);
  if (f.featured !== undefined) add('v.is_featured = ?', f.featured);

  params.push(f.limit, (f.page - 1) * f.limit);
  const sql = `
    SELECT ${VENUE_CARD_SELECT}, COUNT(*) OVER () AS total_count
    FROM venues v ${RATING_JOIN}
    WHERE ${where.join(' AND ')}
    ORDER BY ${SORTS[f.sort]}
    LIMIT $${params.length - 1} OFFSET $${params.length}`;
  const { rows } = await query(sql, params);
  const total = rows.length ? Number(rows[0].total_count) : 0;
  res.json({
    items: rows.map(venueCard),
    page: f.page,
    limit: f.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / f.limit)),
  });
}));

async function loadVisibleVenue(id, user) {
  const { rows } = await query(
    `SELECT v.id, v.owner_id, v.name, v.description, v.city, v.area, v.address, v.capacity_min, v.capacity_max,
            v.price_per_head, v.food_type, v.has_parking, v.setting, v.status, v.is_featured,
            r.avg_rating, COALESCE(r.review_count, 0) AS review_count
     FROM venues v ${RATING_JOIN} WHERE v.id = $1`,
    [id],
  );
  const v = rows[0];
  if (!v) return null;
  const canSeeUnapproved = user && (user.role === 'admin' || user.id === v.owner_id);
  if (v.status !== 'approved' && !canSeeUnapproved) return null;
  return v;
}

// GET /api/venues/:id — full public detail
router.get('/:id', cacheResponse(30), optionalAuth, validate(idParam, 'params'), asyncHandler(async (req, res) => {
  const v = await loadVisibleVenue(req.params.id, req.user);
  if (!v) throw notFound('Venue not found.');
  const [images, amenities, eventTypes, safety] = await Promise.all([
    query('SELECT id, url, caption FROM venue_images WHERE venue_id = $1 ORDER BY sort_order, id', [v.id]),
    query('SELECT name FROM venue_amenities WHERE venue_id = $1 ORDER BY name', [v.id]),
    query(`SELECT et.id, et.slug, et.name FROM venue_event_types vet JOIN event_types et ON et.id = vet.event_type_id
           WHERE vet.venue_id = $1 ORDER BY et.id`, [v.id]),
    query('SELECT * FROM safety_checks WHERE venue_id = $1', [v.id]),
  ]);
  res.json({
    venue: {
      id: v.id,
      name: v.name,
      description: v.description,
      city: v.city,
      area: v.area,
      address: v.address,
      capacityMin: v.capacity_min,
      capacityMax: v.capacity_max,
      pricePerHead: v.price_per_head,
      foodType: v.food_type,
      hasParking: v.has_parking,
      setting: v.setting,
      status: v.status,
      isFeatured: v.is_featured,
      rating: v.avg_rating !== null ? Number(v.avg_rating) : null,
      reviewCount: Number(v.review_count),
      images: images.rows,
      amenities: amenities.rows.map((a) => a.name),
      eventTypes: eventTypes.rows,
      contact: 'The venue phone number is shared once your booking request is accepted.',
    },
    safety: { disclaimer: SAFETY_DISCLAIMER, checks: buildSafetyChecklist(safety.rows) },
  });
}));

const rangeSchema = z.object({ from: isoDate.optional(), to: isoDate.optional() });

// GET /api/venues/:id/availability?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get('/:id/availability', optionalAuth, validate(idParam, 'params'), validate(rangeSchema, 'query'),
  asyncHandler(async (req, res) => {
    const v = await loadVisibleVenue(req.params.id, req.user);
    if (!v) throw notFound('Venue not found.');
    const today = new Date().toISOString().slice(0, 10);
    const from = req.validQuery.from || today;
    const to = req.validQuery.to || new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
    const { rows } = await query(
      `SELECT id, date, slot, status FROM availability
       WHERE venue_id = $1 AND date BETWEEN $2 AND $3 AND date >= CURRENT_DATE
       ORDER BY date, CASE slot WHEN 'morning' THEN 1 WHEN 'afternoon' THEN 2 ELSE 3 END`,
      [v.id, from, to],
    );
    // Public view: booked and blocked both mean "not available"; no booking details leak.
    res.json({ from, to, slots: rows.map((r) => ({ id: r.id, date: r.date, slot: r.slot, status: r.status })) });
  }));

// GET /api/venues/:id/reviews — only visible reviews, all from completed bookings
router.get('/:id/reviews', optionalAuth, validate(idParam, 'params'), asyncHandler(async (req, res) => {
  const v = await loadVisibleVenue(req.params.id, req.user);
  if (!v) throw notFound('Venue not found.');
  const { rows } = await query(
    `SELECT rv.id, rv.rating, rv.body, rv.created_at, u.name AS customer_name, b.event_date, et.name AS event_type
     FROM reviews rv
     JOIN bookings b ON b.id = rv.booking_id AND b.status = 'completed'
     JOIN users u ON u.id = rv.customer_id
     LEFT JOIN event_types et ON et.id = b.event_type_id
     WHERE rv.venue_id = $1 AND rv.is_hidden = false
     ORDER BY rv.created_at DESC LIMIT 50`,
    [v.id],
  );
  res.json({
    items: rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      body: r.body,
      createdAt: r.created_at,
      author: firstName(r.customer_name),
      eventDate: r.event_date,
      eventType: r.event_type,
      verifiedBooking: true,
    })),
  });
}));

export default router;
