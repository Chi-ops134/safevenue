// End-to-end API smoke test. Run against a freshly seeded database with the API running:
//   npm run db:setup && npm run dev   (in one terminal)
//   npm run test:smoke -w server      (in another)
// It creates a few bookings, so re-seed afterwards if you want pristine demo data.
const BASE = process.env.API_URL || 'http://localhost:4000/api';
let passed = 0;
let failed = 0;

async function call(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  return { status: res.status, data };
}

function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  ✓ ${name}`); } else { failed += 1; console.log(`  ✗ ${name}`, extra ?? ''); }
}

const login = async (email, password) => (await call('POST', '/auth/login', { body: { email, password } })).data?.token;

async function main() {
  console.log(`Smoke testing ${BASE}\n`);

  console.log('Auth');
  const customer = await login('customer@safevenue.test', 'Customer@123');
  const owner = await login('owner@safevenue.test', 'Owner@123');
  const admin = await login('admin@safevenue.test', 'Admin@123');
  check('demo users can log in', customer && owner && admin);
  check('wrong password is rejected', (await call('POST', '/auth/login', { body: { email: 'customer@safevenue.test', password: 'nope' } })).status === 401);
  check('invalid register input is rejected', (await call('POST', '/auth/register', { body: { name: 'x', email: 'bad', password: '1', role: 'admin' } })).status === 400);
  const email = `new${Date.now()}@example.test`;
  const reg = await call('POST', '/auth/register', { body: { name: 'New Person', email, password: 'Password@1', role: 'customer' } });
  check('customer can register', reg.status === 201 && reg.data.user.role === 'customer');

  console.log('\nRole-based access');
  check('customer cannot open admin API', (await call('GET', '/admin/stats', { token: customer })).status === 403);
  check('anonymous cannot open owner API', (await call('GET', '/owner/venues')).status === 401);
  check('owner cannot create bookings', (await call('POST', '/bookings', { token: owner, body: {} })).status === 403);

  console.log('\nSearch and privacy');
  const search = await call('GET', '/venues?city=Mumbai&sort=price_asc&limit=2&page=1');
  check('search filters, sorts and paginates', search.status === 200 && search.data.items.length === 2 && search.data.totalPages >= 2
    && search.data.items[0].pricePerHead <= search.data.items[1].pricePerHead);
  const detail = await call('GET', '/venues/1');
  const detailText = JSON.stringify(detail.data);
  check('public venue detail has no phone numbers or emails', !/\+91|@safevenue/.test(detailText));
  check('every safety item has a source', detail.data.safety.checks.every((c) => c.source));
  check('verified safety items carry date and evidence',
    detail.data.safety.checks.filter((c) => c.status === 'verified').every((c) => c.verifiedAt && c.evidenceNote));
  check('pending venue is hidden from the public', (await call('GET', '/venues/10')).status === 404);
  check('SQL-looking input is treated as data', (await call('GET', `/venues?city=${encodeURIComponent("x' OR 1=1 --")}`)).data.total === 0);

  console.log('\nBooking flow and double-booking protection');
  const avail = await call('GET', '/venues/8/availability');
  const open = avail.data.slots.find((s) => s.status === 'open' && s.date > new Date().toISOString().slice(0, 10));
  const req = { venueId: 8, date: open.date, slot: open.slot, guestCount: 50, menuPreference: 'both', eventTypeId: 4, addOns: ['dj'] };
  const b1 = await call('POST', '/bookings', { token: customer, body: req });
  const other = await login('neha.reviewer@safevenue.test', 'Reviewer@123');
  const b2 = await call('POST', '/bookings', { token: other, body: req });
  check('two customers can request the same open slot', b1.status === 201 && b2.status === 201, [b1.data, b2.data]);
  check('booking for too many guests is rejected', (await call('POST', '/bookings', { token: customer, body: { ...req, guestCount: 99999 } })).status === 400);
  const acc = await call('POST', `/owner/bookings/${b1.data.id}/decision`, { token: owner, body: { action: 'accept' } });
  check('owner accepts the first request', acc.status === 200 && acc.data.autoRejected === 1, acc.data);
  const acc2 = await call('POST', `/owner/bookings/${b2.data.id}/decision`, { token: owner, body: { action: 'accept' } });
  check('second request for the same slot cannot be accepted', acc2.status === 400 || acc2.status === 409, acc2.data);
  const slotNow = (await call('GET', '/venues/8/availability')).data.slots.find((s) => s.id === open.id);
  check('slot now shows as booked', slotNow.status === 'booked');
  const b3 = await call('POST', '/bookings', { token: other, body: req });
  check('new requests for a booked slot are refused', b3.status === 409);
  check('reject requires a reason', (await call('POST', `/owner/bookings/${b1.data.id}/decision`, { token: owner, body: { action: 'reject' } })).status === 400);

  console.log('\nContact privacy after acceptance');
  const bd = await call('GET', `/bookings/${b1.data.id}`, { token: customer });
  check('customer sees venue phone once accepted', bd.data.booking.contactVisible && bd.data.booking.venueContact?.phone);
  const pendingId = (await call('GET', '/bookings/mine', { token: customer })).data.items.find((b) => b.status === 'pending')?.id;
  const pd = await call('GET', `/bookings/${pendingId}`, { token: customer });
  check('venue phone hidden while pending', pd.data.booking.venueContact === null);
  check('other customers cannot open the booking', (await call('GET', `/bookings/${b1.data.id}`, { token: other })).status === 404);

  console.log('\nVendors and mock payment');
  check('customer attaches a vendor', (await call('POST', `/bookings/${b1.data.id}/vendors`, { token: customer, body: { vendorId: 1 } })).status === 201);
  const fail = await call('POST', '/payments/mock', { token: customer, body: { bookingId: b1.data.id, simulate: 'failure' } });
  check('simulated payment failure is reported', fail.status === 402);
  const pay = await call('POST', '/payments/mock', { token: customer, body: { bookingId: b1.data.id } });
  check('mock advance payment succeeds', pay.status === 201 && pay.data.payment.provider === 'mock');
  check('advance cannot be paid twice', (await call('POST', '/payments/mock', { token: customer, body: { bookingId: b1.data.id } })).status === 400);

  console.log('\nReviews');
  const mine = (await call('GET', '/bookings/mine', { token: customer })).data.items;
  const completedNoReview = mine.find((b) => b.status === 'completed' && !b.hasReview);
  check('cannot review a booking that is not completed', (await call('POST', '/reviews', { token: customer, body: { bookingId: b1.data.id, rating: 5, body: 'Lovely place, great staff.' } })).status === 400);
  const rv = await call('POST', '/reviews', { token: customer, body: { bookingId: completedNoReview.id, rating: 4, body: 'Lovely place and helpful staff.' } });
  check('can review a completed booking', rv.status === 201, rv.data);
  check('rating outside 1-5 is rejected', (await call('POST', '/reviews', { token: customer, body: { bookingId: completedNoReview.id, rating: 9, body: 'Lovely place and helpful staff.' } })).status === 400);

  console.log('\nSafety layer');
  const ownerVenue = await call('GET', '/owner/venues/1', { token: owner });
  const anyCheck = ownerVenue.data.safety.checks.find((c) => c.status !== 'not_provided');
  check('owner cannot self-verify a safety check',
    (await call('PUT', `/owner/venues/1/safety/${anyCheck.type}`, { token: owner, body: { status: 'verified' } })).status === 400);
  const claimed = (await call('GET', '/admin/safety-checks?status=claimed', { token: admin })).data.items[0];
  check('admin cannot verify without evidence',
    (await call('PUT', `/admin/safety-checks/${claimed.id}`, { token: admin, body: { status: 'verified' } })).status === 400);
  const today = new Date().toISOString().slice(0, 10);
  const ver = await call('PUT', `/admin/safety-checks/${claimed.id}`, { token: admin,
    body: { status: 'verified', verifiedAt: today, verificationMethod: 'site_visit', evidenceNote: 'Smoke test: checked on site.' } });
  check('admin verifies with date, method and evidence', ver.status === 200);

  console.log('\nAdmin');
  const stats = await call('GET', '/admin/stats', { token: admin });
  check('dashboard counts load', stats.status === 200 && stats.data.users > 0 && stats.data.venues === 10);
  check('admin approves the pending venue', (await call('POST', '/admin/venues/10/review', { token: admin, body: { action: 'approve' } })).status === 200);
  check('admin can hide a review', (await call('PATCH', `/admin/reviews/${rv.data.id}`, { token: admin, body: { hidden: true, reason: 'test' } })).status === 200);
  const vendorUpd = await call('PUT', '/admin/vendors/4', { token: admin, body: { idVerification: 'verified', businessVerification: 'pending', policeVerification: 'not_available', isVerified: true } });
  check('vendor cannot be marked verified without a note', vendorUpd.status === 400);
  const disputes = await call('GET', '/admin/disputes?status=open', { token: admin });
  check('admin sees open disputes', disputes.data.items.length >= 1);

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exitCode = 1;
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
