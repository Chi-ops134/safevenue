import { Router } from 'express';
import { query } from '../lib/db.js';
import { asyncHandler } from '../lib/errors.js';
import {
  ADD_ONS, KITTY_PACKAGES, SAFETY_CHECK_LABELS, SAFETY_DISCLAIMER, SLOT_LABELS, SLOTS, VENDOR_CATEGORIES,
} from '../lib/catalog.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  const [eventTypes, cities, stats] = await Promise.all([
    query('SELECT id, slug, name FROM event_types ORDER BY id'),
    query(`SELECT DISTINCT city FROM venues WHERE status = 'approved' ORDER BY city`),
    query(`SELECT
      (SELECT COUNT(*) FROM venues WHERE status = 'approved')::int AS venues,
      (SELECT COUNT(*) FROM safety_checks s JOIN venues v ON v.id = s.venue_id
        WHERE s.status = 'verified' AND v.status = 'approved')::int AS verified_checks,
      (SELECT COUNT(*) FROM reviews WHERE is_hidden = false)::int AS reviews`),
  ]);
  res.json({
    eventTypes: eventTypes.rows,
    // Live counts from the database (no marketing numbers)
    stats: {
      venues: stats.rows[0].venues,
      cities: cities.rowCount,
      verifiedChecks: stats.rows[0].verified_checks,
      reviews: stats.rows[0].reviews,
    },
    cities: cities.rows.map((r) => r.city),
    slots: SLOTS.map((s) => ({ code: s, label: SLOT_LABELS[s] })),
    addOns: ADD_ONS,
    kittyPackages: KITTY_PACKAGES,
    safetyLabels: SAFETY_CHECK_LABELS,
    safetyDisclaimer: SAFETY_DISCLAIMER,
    vendorCategories: VENDOR_CATEGORIES,
  });
}));

export default router;
