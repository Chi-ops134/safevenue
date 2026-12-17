import { Router } from 'express';
import { z } from 'zod';
import { query } from '../lib/db.js';
import { asyncHandler, badRequest, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import {
  idParam, adminSafetySchema, adminVendorSchema, venueReviewSchema, hideReviewSchema, resolveDisputeSchema,
} from '../lib/schemas.js';
import { SAFETY_CHECK_LABELS } from '../lib/catalog.js';
import { vendorPublic } from '../lib/serializers.js';

const router = Router();
router.use(requireAuth('admin'));

// GET /api/admin/stats — dashboard counts
router.get('/stats', asyncHandler(async (req, res) => {
  const { rows } = await query(`
    SELECT
      (SELECT COUNT(*) FROM users)::int AS users,
      (SELECT COUNT(*) FROM users WHERE role = 'customer')::int AS customers,
      (SELECT COUNT(*) FROM users WHERE role = 'owner')::int AS owners,
      (SELECT COUNT(*) FROM venues)::int AS venues,
      (SELECT COUNT(*) FROM venues WHERE status = 'approved')::int AS approved_venues,
      (SELECT COUNT(*) FROM bookings)::int AS bookings,
      (SELECT COUNT(*) FROM bookings WHERE status = 'pending')::int AS pending_bookings,
      (SELECT COUNT(*) FROM venues WHERE status = 'pending')::int AS pending_venues,
      (SELECT COUNT(*) FROM safety_checks WHERE status = 'claimed')::int AS pending_safety_checks,
      (SELECT COUNT(*) FROM vendors WHERE is_verified = false)::int AS unverified_vendors,
      (SELECT COUNT(*) FROM disputes WHERE status = 'open')::int AS open_disputes`);
  const s = rows[0];
  res.json({
    users: s.users, customers: s.customers, owners: s.owners,
    venues: s.venues, approvedVenues: s.approved_venues,
    bookings: s.bookings, pendingBookings: s.pending_bookings,
    pendingVerifications: s.pending_venues + s.pending_safety_checks + s.unverified_vendors,
    pendingVenues: s.pending_venues, pendingSafetyChecks: s.pending_safety_checks,
    unverifiedVendors: s.unverified_vendors, openDisputes: s.open_disputes,
  });
}));

// GET /api/admin/venues?status=pending
router.get('/venues', validate(z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const params = [];
    let filter = '';
    if (req.validQuery.status) { params.push(req.validQuery.status); filter = 'WHERE v.status = $1'; }
    const { rows } = await query(
      `SELECT v.id, v.name, v.city, v.area, v.status, v.rejection_reason, v.is_featured, v.created_at,
              v.capacity_max, v.price_per_head, u.name AS owner_name,
              (SELECT COUNT(*) FROM safety_checks s WHERE s.venue_id = v.id AND s.status = 'verified')::int AS verified_checks,
              (SELECT COUNT(*) FROM safety_checks s WHERE s.venue_id = v.id AND s.status = 'claimed')::int AS claimed_checks
       FROM venues v JOIN users u ON u.id = v.owner_id ${filter}
       ORDER BY CASE v.status WHEN 'pending' THEN 0 ELSE 1 END, v.created_at DESC`, params);
    res.json({
      items: rows.map((r) => ({
        id: r.id, name: r.name, city: r.city, area: r.area, status: r.status, rejectionReason: r.rejection_reason,
        isFeatured: r.is_featured, createdAt: r.created_at, capacityMax: r.capacity_max,
        pricePerHead: r.price_per_head, ownerName: r.owner_name,
        verifiedChecks: r.verified_checks, claimedChecks: r.claimed_checks,
      })),
    });
  }));

// POST /api/admin/venues/:id/review — approve or reject a listing
router.post('/venues/:id/review', validate(idParam, 'params'), validate(venueReviewSchema),
  asyncHandler(async (req, res) => {
    const approve = req.body.action === 'approve';
    const { rowCount } = await query(
      `UPDATE venues SET status = $2, rejection_reason = $3, updated_at = now() WHERE id = $1`,
      [req.params.id, approve ? 'approved' : 'rejected', approve ? null : req.body.reason]);
    if (!rowCount) throw notFound('Venue not found.');
    res.json({ ok: true });
  }));

// PATCH /api/admin/venues/:id/featured
router.patch('/venues/:id/featured', validate(idParam, 'params'), validate(z.object({ featured: z.boolean() })),
  asyncHandler(async (req, res) => {
    const { rowCount } = await query('UPDATE venues SET is_featured = $2 WHERE id = $1', [req.params.id, req.body.featured]);
    if (!rowCount) throw notFound('Venue not found.');
    res.json({ ok: true });
  }));

// GET /api/admin/safety-checks?status=claimed&venueId=
router.get('/safety-checks', validate(z.object({
  status: z.enum(['verified', 'claimed', 'not_available']).optional(),
  venueId: z.coerce.number().int().positive().optional(),
}), 'query'), asyncHandler(async (req, res) => {
  const where = ['TRUE'];
  const params = [];
  if (req.validQuery.status) { params.push(req.validQuery.status); where.push(`s.status = $${params.length}`); }
  if (req.validQuery.venueId) { params.push(req.validQuery.venueId); where.push(`s.venue_id = $${params.length}`); }
  const { rows } = await query(
    `SELECT s.*, v.name AS venue_name, v.city AS venue_city, u.name AS verifier_name
     FROM safety_checks s JOIN venues v ON v.id = s.venue_id LEFT JOIN users u ON u.id = s.verified_by
     WHERE ${where.join(' AND ')}
     ORDER BY CASE s.status WHEN 'claimed' THEN 0 ELSE 1 END, v.name, s.check_type`, params);
  res.json({
    items: rows.map((r) => ({
      id: r.id, venue: { id: r.venue_id, name: r.venue_name, city: r.venue_city },
      type: r.check_type, label: SAFETY_CHECK_LABELS[r.check_type], status: r.status,
      ownerNote: r.owner_note, claimedAt: r.claimed_at, verifiedAt: r.verified_at,
      verificationMethod: r.verification_method, evidenceNote: r.evidence_note, verifierName: r.verifier_name,
    })),
  });
}));

// PUT /api/admin/safety-checks/:id — verify (needs date, method and evidence) or downgrade
router.put('/safety-checks/:id', validate(idParam, 'params'), validate(adminSafetySchema),
  asyncHandler(async (req, res) => {
    const d = req.body;
    if (d.status === 'verified') {
      const today = new Date().toISOString().slice(0, 10);
      if (d.verifiedAt > today) throw badRequest('Verification date cannot be in the future.');
      const { rowCount } = await query(
        `UPDATE safety_checks SET status = 'verified', verified_at = $2, verification_method = $3,
                evidence_note = $4, verified_by = $5, updated_at = now() WHERE id = $1`,
        [req.params.id, d.verifiedAt, d.verificationMethod, d.evidenceNote, req.user.id]);
      if (!rowCount) throw notFound('Safety check not found.');
    } else {
      const { rowCount } = await query(
        `UPDATE safety_checks SET status = $2, verified_at = NULL, verification_method = NULL,
                evidence_note = NULL, verified_by = NULL, updated_at = now() WHERE id = $1`,
        [req.params.id, d.status]);
      if (!rowCount) throw notFound('Safety check not found.');
    }
    res.json({ ok: true });
  }));

// GET /api/admin/vendors — includes phone for admins
router.get('/vendors', asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT * FROM vendors ORDER BY is_verified, name');
  res.json({ items: rows.map((r) => ({ ...vendorPublic(r), phone: r.phone })) });
}));

// PUT /api/admin/vendors/:id — set ID / business / police verification and the overall badge
router.put('/vendors/:id', validate(idParam, 'params'), validate(adminVendorSchema), asyncHandler(async (req, res) => {
  const d = req.body;
  const { rowCount } = await query(
    `UPDATE vendors SET id_verification = $2, business_verification = $3, police_verification = $4,
            is_verified = $5,
            verified_at = CASE WHEN $5 THEN CURRENT_DATE ELSE NULL END,
            verified_by = CASE WHEN $5 THEN $6::int ELSE NULL END,
            verification_note = CASE WHEN $5 THEN $7 ELSE NULL END
     WHERE id = $1`,
    [req.params.id, d.idVerification, d.businessVerification, d.policeVerification, d.isVerified,
      req.user.id, d.verificationNote || null]);
  if (!rowCount) throw notFound('Vendor not found.');
  res.json({ ok: true });
}));

// GET /api/admin/bookings?status=
router.get('/bookings', validate(z.object({
  status: z.enum(['pending', 'accepted', 'rejected', 'completed', 'cancelled']).optional(),
}), 'query'), asyncHandler(async (req, res) => {
  const params = [];
  let filter = '';
  if (req.validQuery.status) { params.push(req.validQuery.status); filter = 'WHERE b.status = $1'; }
  const { rows } = await query(
    `SELECT b.id, b.status, b.event_date, b.slot, b.guest_count, b.estimated_total, b.created_at,
            v.id AS venue_id, v.name AS venue_name, v.city, c.name AS customer_name,
            (SELECT COUNT(*) FROM disputes d WHERE d.booking_id = b.id AND d.status = 'open')::int AS open_disputes
     FROM bookings b JOIN venues v ON v.id = b.venue_id JOIN users c ON c.id = b.customer_id
     ${filter} ORDER BY b.created_at DESC LIMIT 500`, params);
  res.json({
    items: rows.map((r) => ({
      id: r.id, status: r.status, eventDate: r.event_date, slot: r.slot, guestCount: r.guest_count,
      estimatedTotal: r.estimated_total, createdAt: r.created_at,
      venue: { id: r.venue_id, name: r.venue_name, city: r.city }, customerName: r.customer_name,
      openDisputes: r.open_disputes,
    })),
  });
}));

// GET /api/admin/disputes?status=open
router.get('/disputes', validate(z.object({ status: z.enum(['open', 'resolved']).optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const params = [];
    let filter = '';
    if (req.validQuery.status) { params.push(req.validQuery.status); filter = 'WHERE d.status = $1'; }
    const { rows } = await query(
      `SELECT d.*, u.name AS raised_by_name, u.role AS raised_by_role, b.status AS booking_status,
              b.event_date, v.name AS venue_name
       FROM disputes d JOIN users u ON u.id = d.raised_by JOIN bookings b ON b.id = d.booking_id
       JOIN venues v ON v.id = b.venue_id ${filter}
       ORDER BY CASE d.status WHEN 'open' THEN 0 ELSE 1 END, d.created_at DESC`, params);
    res.json({
      items: rows.map((r) => ({
        id: r.id, bookingId: r.booking_id, reason: r.reason, status: r.status, resolution: r.resolution,
        createdAt: r.created_at, resolvedAt: r.resolved_at,
        raisedBy: { name: r.raised_by_name, role: r.raised_by_role },
        booking: { status: r.booking_status, eventDate: r.event_date, venueName: r.venue_name },
      })),
    });
  }));

// POST /api/admin/disputes/:id/resolve
router.post('/disputes/:id/resolve', validate(idParam, 'params'), validate(resolveDisputeSchema),
  asyncHandler(async (req, res) => {
    const { rowCount } = await query(
      `UPDATE disputes SET status = 'resolved', resolution = $2, resolved_by = $3, resolved_at = now()
       WHERE id = $1 AND status = 'open'`, [req.params.id, req.body.resolution, req.user.id]);
    if (!rowCount) throw notFound('Open dispute not found.');
    res.json({ ok: true });
  }));

// GET /api/admin/reviews
router.get('/reviews', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT rv.*, v.name AS venue_name, u.name AS customer_name FROM reviews rv
     JOIN venues v ON v.id = rv.venue_id JOIN users u ON u.id = rv.customer_id
     ORDER BY rv.created_at DESC LIMIT 500`);
  res.json({
    items: rows.map((r) => ({
      id: r.id, rating: r.rating, body: r.body, isHidden: r.is_hidden, hiddenReason: r.hidden_reason,
      createdAt: r.created_at, venueName: r.venue_name, customerName: r.customer_name, bookingId: r.booking_id,
    })),
  });
}));

// PATCH /api/admin/reviews/:id — hide or unhide an abusive review
router.patch('/reviews/:id', validate(idParam, 'params'), validate(hideReviewSchema), asyncHandler(async (req, res) => {
  const { rowCount } = await query(
    'UPDATE reviews SET is_hidden = $2, hidden_reason = $3 WHERE id = $1',
    [req.params.id, req.body.hidden, req.body.hidden ? req.body.reason || 'Hidden by admin' : null]);
  if (!rowCount) throw notFound('Review not found.');
  res.json({ ok: true });
}));

export default router;
