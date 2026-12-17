import { SAFETY_CHECK_TYPES, SAFETY_CHECK_LABELS } from './catalog.js';

const METHOD_LABELS = {
  site_visit: 'on-site visit',
  document_review: 'document review',
  video_call: 'live video walkthrough',
};

const STALE_AFTER_DAYS = 365;

// Builds the full 8-item safety checklist for a venue. Every item carries a human-readable
// "source" so no badge is ever shown without saying who stated it and when.
export function buildSafetyChecklist(rows) {
  const byType = Object.fromEntries(rows.map((r) => [r.check_type, r]));
  return SAFETY_CHECK_TYPES.map((type) => {
    const r = byType[type];
    const base = { id: r?.id ?? null, type, label: SAFETY_CHECK_LABELS[type] };
    if (!r) {
      return { ...base, status: 'not_provided', source: 'The venue has not provided this information yet.' };
    }
    const item = {
      ...base,
      status: r.status,
      ownerNote: r.owner_note,
      claimedAt: r.claimed_at,
      verifiedAt: r.verified_at,
      verificationMethod: r.verification_method,
      evidenceNote: r.status === 'verified' ? r.evidence_note : null,
      updatedAt: r.updated_at,
    };
    if (r.status === 'verified') {
      const ageDays = Math.floor((Date.now() - Date.parse(r.verified_at)) / 86400000);
      item.stale = ageDays > STALE_AFTER_DAYS;
      item.source = `Verified by the SafeVenue team via ${METHOD_LABELS[r.verification_method]} on ${r.verified_at}.`;
    } else if (r.status === 'claimed') {
      item.source = 'Claimed by the venue. Not yet verified by SafeVenue.';
    } else {
      item.source = 'The venue says this is not available.';
    }
    return item;
  });
}

export function venueCard(r) {
  return {
    id: r.id,
    name: r.name,
    city: r.city,
    area: r.area,
    capacityMin: r.capacity_min,
    capacityMax: r.capacity_max,
    pricePerHead: r.price_per_head,
    foodType: r.food_type,
    hasParking: r.has_parking,
    setting: r.setting,
    isFeatured: r.is_featured,
    rating: r.avg_rating !== null && r.avg_rating !== undefined ? Number(r.avg_rating) : null,
    reviewCount: Number(r.review_count || 0),
    coverUrl: r.cover_url || null,
    verifiedChecks: Number(r.verified_checks || 0),
    eventTypes: r.event_types || [],
  };
}

// Public vendor shape. Phone numbers are never included here.
export function vendorPublic(r) {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    city: r.city,
    description: r.description,
    priceMin: r.price_min,
    priceMax: r.price_max,
    priceUnit: r.price_unit,
    verification: {
      isVerified: r.is_verified,
      verifiedAt: r.verified_at,
      note: r.is_verified ? r.verification_note : null,
      id: r.id_verification,
      business: r.business_verification,
      police: r.police_verification,
      source: r.is_verified
        ? `Verified by the SafeVenue team on ${r.verified_at}.`
        : 'Not yet verified by SafeVenue. Details are as provided by the vendor.',
    },
  };
}

export function firstName(name) {
  return (name || '').split(' ')[0];
}
