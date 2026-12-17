// Preview mode: answers the app's API calls in the browser from a data snapshot, so the
// site can be explored with no server. Browsing works; sign-in and bookings need the real API.
import { AxiosError } from 'axios';
import data from './demo-data.json';

const READ_ONLY = 'This is a read-only preview. Run the full app (npm run dev) to sign in, book and manage venues.';

const SORTS = {
  price_asc: (a, b) => a.pricePerHead - b.pricePerHead,
  price_desc: (a, b) => b.pricePerHead - a.pricePerHead,
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.reviewCount - a.reviewCount,
  capacity: (a, b) => b.capacityMax - a.capacityMax,
  newest: (a, b) => b.id - a.id,
};

function searchVenues(q) {
  let items = Object.values(data.venues).map((v) => v);
  const has = (k) => q[k] !== undefined && q[k] !== '';
  if (has('city')) items = items.filter((v) => v.card.city.toLowerCase() === q.city.toLowerCase());
  if (has('q')) { const s = q.q.toLowerCase(); items = items.filter((v) => `${v.card.name} ${v.card.area}`.toLowerCase().includes(s)); }
  if (has('eventType')) items = items.filter((v) => v.card.eventTypes.includes(q.eventType));
  if (has('date')) items = items.filter((v) => v.availability.some((s) => s.date === q.date && s.status === 'open'));
  if (has('guests')) items = items.filter((v) => v.card.capacityMax >= Number(q.guests));
  if (has('budget')) items = items.filter((v) => v.card.pricePerHead <= Number(q.budget));
  if (has('food')) items = items.filter((v) => [q.food, 'both'].includes(v.card.foodType));
  if (has('parking')) items = items.filter((v) => String(v.card.hasParking) === String(q.parking));
  if (has('setting')) items = items.filter((v) => [q.setting, 'both'].includes(v.card.setting));
  if (has('featured')) items = items.filter((v) => String(v.card.isFeatured) === String(q.featured));
  const cards = items.map((v) => v.card).sort(SORTS[q.sort] || SORTS.rating);
  const limit = Number(q.limit) || 9;
  const page = Number(q.page) || 1;
  return {
    items: cards.slice((page - 1) * limit, page * limit), page, limit, total: cards.length,
    totalPages: Math.max(1, Math.ceil(cards.length / limit)),
  };
}

function route(method, path, params) {
  if (method !== 'get') return [403, { error: READ_ONLY }];
  if (path === '/meta') return [200, data.meta];
  if (path === '/auth/me') return [401, { error: 'Not signed in.' }];
  if (path === '/venues') return [200, searchVenues(params)];
  let m = path.match(/^\/venues\/(\d+)(\/availability|\/reviews)?$/);
  if (m) {
    const v = data.venues[m[1]];
    if (!v) return [404, { error: 'Venue not found.' }];
    if (m[2] === '/availability') {
      const slots = v.availability.filter((s) => (!params.from || s.date >= params.from) && (!params.to || s.date <= params.to));
      return [200, { from: params.from, to: params.to, slots }];
    }
    if (m[2] === '/reviews') return [200, { items: v.reviews }];
    return [200, v.detail];
  }
  if (path === '/vendors') {
    let items = data.vendors;
    if (params.city) items = items.filter((x) => x.city.toLowerCase() === params.city.toLowerCase());
    if (params.category) items = items.filter((x) => x.category === params.category);
    if (params.verified) items = items.filter((x) => String(x.verification.isVerified) === params.verified);
    return [200, { items, page: 1, limit: 50, total: items.length, totalPages: 1 }];
  }
  m = path.match(/^\/vendors\/(\d+)$/);
  if (m) {
    const vendor = data.vendors.find((x) => x.id === Number(m[1]));
    return vendor ? [200, { vendor }] : [404, { error: 'Vendor not found.' }];
  }
  return [403, { error: READ_ONLY }];
}

export async function demoAdapter(config) {
  const path = config.url.replace(/^https?:\/\/[^/]+/, '').replace(/^\/api/, '').split('?')[0];
  const [status, body] = route((config.method || 'get').toLowerCase(), path, config.params || {});
  await new Promise((r) => setTimeout(r, 120)); // feel like a network call, so loading states show
  const response = { data: body, status, statusText: String(status), headers: {}, config, request: {} };
  if (status >= 400) throw new AxiosError(body.error, String(status), config, null, response);
  return response;
}

export const DEMO_CAPTURED_AT = data.capturedAt;
