import { z } from 'zod';
import { SLOTS, SAFETY_CHECK_TYPES, VENDOR_CATEGORIES, ADD_ONS } from './catalog.js';

const trimmed = (min, max) => z.string().trim().min(min).max(max);
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').refine(
  (s) => !Number.isNaN(Date.parse(s)), 'Invalid date');
export const idParam = z.object({ id: z.coerce.number().int().positive() });
const phone = z.string().trim().regex(/^\+?[0-9 -]{8,16}$/, 'Enter a valid phone number');

export const registerSchema = z.object({
  name: trimmed(2, 120),
  email: z.string().trim().toLowerCase().email().max(255),
  phone: phone.optional().or(z.literal('').transform(() => undefined)),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.enum(['customer', 'owner']), // admins cannot self-register
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});

const boolish = z.enum(['true', 'false']).transform((v) => v === 'true');

export const venueSearchSchema = z.object({
  city: trimmed(1, 80).optional(),
  eventType: trimmed(1, 40).optional(),
  date: isoDate.optional(),
  guests: z.coerce.number().int().positive().max(100000).optional(),
  budget: z.coerce.number().int().positive().max(1000000).optional(),
  food: z.enum(['veg', 'non_veg']).optional(),
  parking: boolish.optional(),
  setting: z.enum(['indoor', 'outdoor']).optional(),
  q: trimmed(1, 100).optional(),
  featured: boolish.optional(),
  sort: z.enum(['price_asc', 'price_desc', 'rating', 'capacity', 'newest']).default('rating'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(9),
});

export const venueSchema = z.object({
  name: trimmed(3, 150),
  description: trimmed(10, 5000),
  city: trimmed(2, 80),
  area: trimmed(2, 120).optional().or(z.literal('').transform(() => undefined)),
  address: trimmed(5, 500),
  capacityMin: z.coerce.number().int().min(1).max(100000),
  capacityMax: z.coerce.number().int().min(1).max(100000),
  pricePerHead: z.coerce.number().int().min(0).max(1000000),
  foodType: z.enum(['veg', 'non_veg', 'both']),
  hasParking: z.coerce.boolean(),
  setting: z.enum(['indoor', 'outdoor', 'both']),
  contactPhone: phone,
  eventTypeIds: z.array(z.coerce.number().int().positive()).min(1, 'Choose at least one event type').max(10),
  amenities: z.array(trimmed(1, 100)).max(40).default([]),
}).refine((v) => v.capacityMax >= v.capacityMin, { message: 'Max capacity must be at least min capacity', path: ['capacityMax'] });

export const availabilitySchema = z.object({
  from: isoDate,
  to: isoDate,
  slots: z.array(z.enum(SLOTS)).min(1).max(3),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(), // 0 = Sunday
}).refine((v) => v.to >= v.from, { message: '"to" must be on or after "from"', path: ['to'] });

export const availabilityUpdateSchema = z.object({
  status: z.enum(['open', 'blocked']),
});

export const ownerSafetySchema = z.object({
  status: z.enum(['claimed', 'not_available']), // owners can never self-verify
  ownerNote: trimmed(0, 1000).optional(),
});

export const adminSafetySchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('verified'),
    verifiedAt: isoDate,
    verificationMethod: z.enum(['site_visit', 'document_review', 'video_call']),
    evidenceNote: trimmed(10, 2000),
  }),
  z.object({ status: z.literal('claimed') }),
  z.object({ status: z.literal('not_available') }),
]);

export const bookingSchema = z.object({
  venueId: z.coerce.number().int().positive(),
  date: isoDate,
  slot: z.enum(SLOTS),
  guestCount: z.coerce.number().int().min(1).max(100000),
  menuPreference: z.enum(['veg', 'non_veg', 'both']),
  eventTypeId: z.coerce.number().int().positive(),
  addOns: z.array(z.enum(ADD_ONS.map((a) => a.code))).max(ADD_ONS.length).default([]),
  notes: trimmed(0, 1000).optional(),
});

export const bookingDecisionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('accept') }),
  z.object({ action: z.literal('reject'), reason: trimmed(5, 500) }),
  z.object({ action: z.literal('complete') }),
]);

export const cancelSchema = z.object({ reason: trimmed(0, 500).optional() });

export const attachVendorSchema = z.object({
  vendorId: z.coerce.number().int().positive(),
  notes: trimmed(0, 500).optional(),
});

export const reviewSchema = z.object({
  bookingId: z.coerce.number().int().positive(),
  rating: z.coerce.number().int().min(1).max(5),
  body: trimmed(10, 2000),
});

export const disputeSchema = z.object({ reason: trimmed(10, 2000) });
export const resolveDisputeSchema = z.object({ resolution: trimmed(5, 2000) });

export const paymentSchema = z.object({
  bookingId: z.coerce.number().int().positive(),
  simulate: z.enum(['success', 'failure']).default('success'),
});

export const vendorSearchSchema = z.object({
  city: trimmed(1, 80).optional(),
  category: z.enum(VENDOR_CATEGORIES).optional(),
  verified: boolish.optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const verificationLevel = z.enum(['verified', 'pending', 'not_available']);
export const adminVendorSchema = z.object({
  idVerification: verificationLevel,
  businessVerification: verificationLevel,
  policeVerification: verificationLevel,
  isVerified: z.boolean(),
  verificationNote: trimmed(0, 1000).optional(),
}).refine((v) => !v.isVerified || (v.verificationNote && v.verificationNote.length >= 10), {
  message: 'A verification note (at least 10 characters) is required to mark a vendor verified',
  path: ['verificationNote'],
});

export const venueReviewSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('approve') }),
  z.object({ action: z.literal('reject'), reason: trimmed(5, 500) }),
]);

export const hideReviewSchema = z.object({
  hidden: z.boolean(),
  reason: trimmed(0, 500).optional(),
});

export { SAFETY_CHECK_TYPES };
