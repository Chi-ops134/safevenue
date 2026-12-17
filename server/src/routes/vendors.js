import { Router } from 'express';
import { query } from '../lib/db.js';
import { asyncHandler, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { vendorSearchSchema, idParam } from '../lib/schemas.js';
import { vendorPublic } from '../lib/serializers.js';

const router = Router();

// GET /api/vendors?city&category&verified&page&limit
router.get('/', validate(vendorSearchSchema, 'query'), asyncHandler(async (req, res) => {
  const f = req.validQuery;
  const where = ['TRUE'];
  const params = [];
  if (f.city) { params.push(f.city); where.push(`LOWER(city) = LOWER($${params.length})`); }
  if (f.category) { params.push(f.category); where.push(`category = $${params.length}`); }
  if (f.verified !== undefined) { params.push(f.verified); where.push(`is_verified = $${params.length}`); }
  params.push(f.limit, (f.page - 1) * f.limit);
  const { rows } = await query(
    `SELECT *, COUNT(*) OVER () AS total_count FROM vendors WHERE ${where.join(' AND ')}
     ORDER BY is_verified DESC, name LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  const total = rows.length ? Number(rows[0].total_count) : 0;
  res.json({
    items: rows.map(vendorPublic), page: f.page, limit: f.limit, total,
    totalPages: Math.max(1, Math.ceil(total / f.limit)),
  });
}));

// GET /api/vendors/:id
router.get('/:id', validate(idParam, 'params'), asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT * FROM vendors WHERE id = $1', [req.params.id]);
  if (!rows[0]) throw notFound('Vendor not found.');
  res.json({ vendor: vendorPublic(rows[0]) });
}));

export default router;
