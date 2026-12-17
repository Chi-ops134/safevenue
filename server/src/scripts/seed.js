// Seeds demo data. Safe to run repeatedly: it wipes all app tables first.
//
// HONESTY NOTE: every venue, vendor and person here is fictional. Seeded "verified" safety checks
// and vendor badges are sample records so the UI can be explored; their evidence notes say
// "[Demo data]" so they can never be mistaken for a real verification.
import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '../lib/db.js';
import { config } from '../lib/config.js';
import { fileURLToPath } from 'node:url';
import { SAFETY_CHECK_TYPES, estimateTotal } from '../lib/catalog.js';

const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);
const today = new Date(iso(new Date()));
const daysFromToday = (n) => iso(new Date(today.getTime() + n * DAY));

// Small deterministic PRNG so seed output is the same every run
let seedState = 42;
const rand = () => {
  seedState = (seedState * 1103515245 + 12345) % 2147483648;
  return seedState / 2147483648;
};

const DEMO_USERS = [
  { key: 'customer', name: 'Priya Sharma', email: 'customer@safevenue.test', phone: '+91 90000 00001', password: 'Customer@123', role: 'customer' },
  { key: 'owner', name: 'Rohan Mehta', email: 'owner@safevenue.test', phone: '+91 90000 00002', password: 'Owner@123', role: 'owner' },
  { key: 'admin', name: 'Asha Verma', email: 'admin@safevenue.test', phone: '+91 90000 00003', password: 'Admin@123', role: 'admin' },
  // Sample reviewers (so venues have ratings). Same password pattern, not advertised in the UI.
  { key: 'r1', name: 'Neha Kapoor', email: 'neha.reviewer@safevenue.test', phone: '+91 90000 00011', password: 'Reviewer@123', role: 'customer' },
  { key: 'r2', name: 'Kabir Singh', email: 'kabir.reviewer@safevenue.test', phone: '+91 90000 00012', password: 'Reviewer@123', role: 'customer' },
  { key: 'r3', name: 'Meera Iyer', email: 'meera.reviewer@safevenue.test', phone: '+91 90000 00013', password: 'Reviewer@123', role: 'customer' },
];

const EVENT_TYPES = [
  { slug: 'wedding', name: 'Wedding' },
  { slug: 'birthday', name: 'Birthday' },
  { slug: 'kitty-party', name: 'Kitty party' },
  { slug: 'corporate', name: 'Corporate' },
];

const VENUES = [
  { name: 'The Banyan Courtyard', city: 'Mumbai', area: 'Andheri West', cap: [50, 400], price: 1400, food: 'both', parking: true, setting: 'both', types: ['wedding', 'birthday', 'corporate'], featured: true, colors: ['#0f766e', '#99f6e4'],
    desc: 'A leafy courtyard with a covered banquet hall, ideal for sangeets and receptions. Separate bridal room and in-house catering.',
    amenities: ['Air conditioning', 'Bridal room', 'In-house catering', 'Stage', 'Valet parking', 'Wheelchair access'] },
  { name: 'Chai Terrace Lounge', city: 'Mumbai', area: 'Bandra West', cap: [10, 60], price: 650, food: 'veg', parking: false, setting: 'indoor', types: ['kitty-party', 'birthday'], featured: true, colors: ['#b45309', '#fde68a'],
    desc: 'A cosy first-floor lounge built for kitty parties: private section, housie set-up, and a tea-time menu.',
    amenities: ['Air conditioning', 'Private section', 'Housie set-up', 'Music system', 'Lift'] },
  { name: 'Harbour View Hall', city: 'Mumbai', area: 'Colaba', cap: [30, 150], price: 1800, food: 'both', parking: true, setting: 'indoor', types: ['corporate', 'birthday'], featured: true, colors: ['#1e3a8a', '#bfdbfe'],
    desc: 'Sea-facing hall with projector and conferencing kit for offsites, launches and milestone birthdays.',
    amenities: ['Projector', 'Wi-Fi', 'Air conditioning', 'Green room', 'Lift'] },
  { name: 'Marigold Garden', city: 'Mumbai', area: 'Thane', cap: [100, 800], price: 950, food: 'veg', parking: true, setting: 'outdoor', types: ['wedding', 'corporate'], featured: false, colors: ['#c2410c', '#fed7aa'],
    desc: 'A large open lawn with a mandap area and generator back-up, popular for day weddings.',
    amenities: ['Mandap area', 'Generator back-up', 'Changing rooms', 'Open lawn'] },
  { name: 'Saffron Rooftop', city: 'Delhi', area: 'Hauz Khas', cap: [20, 120], price: 1250, food: 'both', parking: false, setting: 'outdoor', types: ['birthday', 'kitty-party', 'corporate'], featured: true, colors: ['#9d174d', '#fbcfe8'],
    desc: 'Open-air rooftop with fairy lights and a view of the lake. Heaters in winter.',
    amenities: ['Outdoor heaters', 'Bar counter', 'Music system', 'Fairy lighting'] },
  { name: 'Lotus Banquets', city: 'Delhi', area: 'Rajouri Garden', cap: [80, 600], price: 1100, food: 'both', parking: true, setting: 'indoor', types: ['wedding', 'birthday'], featured: false, colors: ['#6d28d9', '#ddd6fe'],
    desc: 'Two pillar-less halls that can be combined, with separate dining and valet parking.',
    amenities: ['Air conditioning', 'Two halls', 'Valet parking', 'Bridal room', 'Stage', 'Wheelchair access'] },
  { name: 'Kitty Corner Cafe', city: 'Delhi', area: 'Lajpat Nagar', cap: [8, 40], price: 500, food: 'veg', parking: true, setting: 'indoor', types: ['kitty-party', 'birthday'], featured: false, colors: ['#be185d', '#fce7f3'],
    desc: 'A bright cafe with a reservable back room, board games and a ladies-only staff option for kitty groups.',
    amenities: ['Private room', 'Board games', 'Air conditioning', 'Housie set-up'] },
  { name: 'Cubbon Glasshouse', city: 'Bengaluru', area: 'MG Road', cap: [40, 250], price: 1600, food: 'both', parking: true, setting: 'both', types: ['wedding', 'corporate', 'birthday'], featured: true, colors: ['#15803d', '#bbf7d0'],
    desc: 'A glass-walled hall opening onto a garden. Natural light by day, warm lighting by night.',
    amenities: ['Garden', 'Air conditioning', 'Projector', 'Wi-Fi', 'Stage'] },
  { name: 'Filter Coffee Club', city: 'Bengaluru', area: 'Indiranagar', cap: [10, 50], price: 700, food: 'veg', parking: false, setting: 'indoor', types: ['kitty-party', 'birthday', 'corporate'], featured: true, colors: ['#78350f', '#fde68a'],
    desc: 'A heritage bungalow cafe with a private hall for small celebrations and team lunches.',
    amenities: ['Private hall', 'Wi-Fi', 'Music system', 'Board games'] },
  // Submitted but not yet approved: shows up in the admin approval queue, not in public search.
  { name: 'Silk Route Pavilion', city: 'Bengaluru', area: 'Whitefield', cap: [60, 500], price: 1300, food: 'non_veg', parking: true, setting: 'indoor', types: ['wedding', 'corporate'], featured: false, status: 'pending', colors: ['#334155', '#cbd5e1'],
    desc: 'A newly built banquet hall with a large LED wall, awaiting admin approval.',
    amenities: ['LED wall', 'Air conditioning', 'Valet parking', 'Green room'] },
];

const VENDORS = [
  { name: 'Annapurna Caterers', category: 'catering', city: 'Mumbai', price: [450, 1200], unit: 'per_head', desc: 'North and South Indian buffets, live counters, Jain options.', id: 'verified', biz: 'verified', police: 'verified', verified: true, daysAgo: 40 },
  { name: 'Petal & Drape Decor', category: 'decoration', city: 'Delhi', price: [8000, 60000], unit: 'per_event', desc: 'Floral and theme decor for weddings, birthdays and kitty parties.', id: 'verified', biz: 'verified', police: 'not_available', verified: true, daysAgo: 75 },
  { name: 'Sugar Bloom Cakes', category: 'cake', city: 'Bengaluru', price: [900, 6000], unit: 'per_piece', desc: 'Eggless custom cakes and dessert tables.', id: 'verified', biz: 'pending', police: 'not_available', verified: false },
  { name: 'DJ Beatbox Sid', category: 'dj', city: 'Mumbai', price: [6000, 25000], unit: 'per_event', desc: 'DJ with sound and lights, Bollywood and retro sets.', id: 'pending', biz: 'pending', police: 'pending', verified: false },
  { name: 'Frame Story Studio', category: 'photography', city: 'Delhi', price: [5000, 80000], unit: 'per_event', desc: 'Candid photography and short films for every kind of event.', id: 'verified', biz: 'verified', police: 'verified', verified: true, daysAgo: 20 },
];

const METHODS = ['site_visit', 'document_review', 'video_call'];
const EVIDENCE = {
  cctv: 'Cameras seen at entrance, hall and parking; recording screen checked.',
  security_guard: 'Guard present at gate during visit; agency contract sighted.',
  female_staff: 'Two female staff on roster for event days; roster sighted.',
  secure_parking: 'Gated parking with attendant; boom barrier at entry.',
  fire_extinguisher: 'Extinguishers seen on each floor; refill tags in date.',
  first_aid_kit: 'Kit present at reception and stocked.',
  emergency_exit: 'Exit signs lit; exit route clear and unlocked.',
  washroom_cleanliness: 'Washrooms clean at time of visit; cleaning log on wall.',
};

function placeholderSvg(title, subtitle, [c1, c2], variant) {
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shapes = [
    '<circle cx="980" cy="140" r="220" fill="#fff" opacity="0.12"/><circle cx="160" cy="620" r="260" fill="#fff" opacity="0.10"/>',
    '<rect x="760" y="-80" width="520" height="520" rx="80" transform="rotate(18 1000 200)" fill="#fff" opacity="0.12"/>',
    '<path d="M0 600 Q 300 420 600 560 T 1200 520 V 800 H 0 Z" fill="#fff" opacity="0.14"/>',
  ][variant % 3];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
  <rect width="1200" height="800" fill="url(#g)"/>${shapes}
  <text x="70" y="660" font-family="Georgia, serif" font-size="64" fill="#fff">${esc(title)}</text>
  <text x="72" y="720" font-family="Arial, sans-serif" font-size="30" fill="#fff" opacity="0.9">${esc(subtitle)}</text>
  <text x="72" y="90" font-family="Arial, sans-serif" font-size="22" fill="#fff" opacity="0.8">DEMO PHOTO PLACEHOLDER</text>
</svg>`;
}

async function main() {
  // Demo photos live in server/seed-assets (committed to git, served at /seed-assets).
  // If a real photo exists in seed-assets/photos it is used; otherwise an SVG placeholder is generated.
  const assetsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../seed-assets');
  const photosDir = path.join(assetsDir, 'photos');
  const genDir = path.join(assetsDir, 'generated');
  await fs.mkdir(genDir, { recursive: true });
  const photoCredits = JSON.parse(await fs.readFile(path.join(photosDir, 'credits.json'), 'utf8').catch(() => '{}'));

  await withTransaction(async (db) => {
    await db.query(`TRUNCATE payments, reviews, vendor_bookings, disputes, vendors, availability, bookings,
                    safety_checks, venue_amenities, venue_images, venue_event_types, venues, event_types, users
                    RESTART IDENTITY CASCADE`);

    const users = {};
    for (const u of DEMO_USERS) {
      const hash = await bcrypt.hash(u.password, config.bcryptRounds);
      const { rows } = await db.query(
        'INSERT INTO users (name, email, phone, password_hash, role) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [u.name, u.email, u.phone, hash, u.role]);
      users[u.key] = rows[0].id;
    }

    const eventTypes = {};
    for (const e of EVENT_TYPES) {
      const { rows } = await db.query('INSERT INTO event_types (slug, name) VALUES ($1, $2) RETURNING id', [e.slug, e.name]);
      eventTypes[e.slug] = rows[0].id;
    }

    const venueIds = [];
    for (const [i, v] of VENUES.entries()) {
      const { rows } = await db.query(
        `INSERT INTO venues (owner_id, name, description, city, area, address, capacity_min, capacity_max, price_per_head,
                             food_type, has_parking, setting, contact_phone, status, is_featured)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
        [users.owner, v.name, v.desc, v.city, v.area, `${10 + i * 7}, Demo Street, ${v.area}, ${v.city}`,
          v.cap[0], v.cap[1], v.price, v.food, v.parking, v.setting, `+91 98${String(10000000 + i * 1111111).slice(0, 8)}`,
          v.status || 'approved', v.featured]);
      const id = rows[0].id;
      venueIds.push(id);

      for (const slug of v.types) {
        await db.query('INSERT INTO venue_event_types (venue_id, event_type_id) VALUES ($1, $2)', [id, eventTypes[slug]]);
      }
      for (const a of v.amenities) {
        await db.query('INSERT INTO venue_amenities (venue_id, name) VALUES ($1, $2)', [id, a]);
      }
      const captions = ['Main space', 'Seating', 'Entrance'];
      for (let k = 0; k < 3; k += 1) {
        const photo = `venue-${i + 1}-${k + 1}.jpg`;
        let url;
        let caption = captions[k];
        const hasPhoto = await fs.access(path.join(photosDir, photo)).then(() => true, () => false);
        if (hasPhoto) {
          url = `/seed-assets/photos/${photo}`;
          if (photoCredits[photo]) caption = `${captions[k]} · Photo: ${photoCredits[photo]}`;
        } else {
          const file = `venue-${i + 1}-${k + 1}.svg`;
          await fs.writeFile(path.join(genDir, file), placeholderSvg(v.name, `${captions[k]} · ${v.area}, ${v.city}`, v.colors, k));
          url = `/seed-assets/generated/${file}`;
        }
        await db.query('INSERT INTO venue_images (venue_id, url, caption, sort_order) VALUES ($1,$2,$3,$4)',
          [id, url, caption, k]);
      }

      // Safety checks: a realistic mix. Roughly 45% verified, 35% claimed, 10% not available, 10% not provided.
      for (const type of SAFETY_CHECK_TYPES) {
        const r = rand();
        if (r > 0.9) continue; // not provided by the venue
        const claimedAt = daysFromToday(-120 - Math.floor(rand() * 60));
        if (v.status !== 'pending' && r < 0.45) {
          const verifiedAt = daysFromToday(-(5 + Math.floor(rand() * 150)));
          await db.query(
            `INSERT INTO safety_checks (venue_id, check_type, status, owner_note, claimed_at, verified_at, verified_by,
                                        verification_method, evidence_note)
             VALUES ($1,$2,'verified',$3,$4,$5,$6,$7,$8)`,
            [id, type, 'Available on all event days.', claimedAt, verifiedAt, users.admin,
              METHODS[Math.floor(rand() * METHODS.length)], `[Demo data] ${EVIDENCE[type]}`]);
        } else if (r < 0.8) {
          await db.query(
            `INSERT INTO safety_checks (venue_id, check_type, status, owner_note, claimed_at)
             VALUES ($1,$2,'claimed',$3,$4)`, [id, type, 'Provided by the venue; awaiting verification.', claimedAt]);
        } else {
          await db.query(
            `INSERT INTO safety_checks (venue_id, check_type, status, owner_note, claimed_at)
             VALUES ($1,$2,'not_available',$3,$4)`, [id, type, 'Not offered at this venue.', claimedAt]);
        }
      }

      // Availability for the next 60 days on approved venues
      if (v.status !== 'pending') {
        await db.query(
          `INSERT INTO availability (venue_id, date, slot)
           SELECT $1, d::date, s FROM generate_series(CURRENT_DATE, CURRENT_DATE + 60, interval '1 day') d
           CROSS JOIN unnest(ARRAY['morning','afternoon','evening']) s
           WHERE s <> 'morning' OR EXTRACT(DOW FROM d) IN (0, 6)
           ON CONFLICT DO NOTHING`, [id]);
      }
    }

    // Bookings that exercise every status
    const venuePrice = (idx) => VENUES[idx].price;
    async function booking({ customer, venueIdx, offset, slot, guests, menu, type, addOns = [], status, reason, notes }) {
      const date = daysFromToday(offset);
      const venueId = venueIds[venueIdx];
      const total = estimateTotal({ pricePerHead: venuePrice(venueIdx), guestCount: guests, addOnCodes: addOns });
      const { rows: slotRows } = await db.query(
        `INSERT INTO availability (venue_id, date, slot) VALUES ($1,$2,$3)
         ON CONFLICT (venue_id, date, slot) DO UPDATE SET date = EXCLUDED.date RETURNING id`, [venueId, date, slot]);
      const { rows } = await db.query(
        `INSERT INTO bookings (customer_id, venue_id, availability_id, event_type_id, event_date, slot, guest_count,
                               menu_preference, add_ons, notes, status, status_reason, estimated_total, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, now() - interval '30 days') RETURNING id`,
        [users[customer], venueId, slotRows[0].id, eventTypes[type], date, slot, guests, menu, JSON.stringify(addOns),
          notes || null, status, reason || null, total]);
      if (['accepted', 'completed'].includes(status)) {
        await db.query(`UPDATE availability SET status = 'booked', booking_id = $1 WHERE id = $2`, [rows[0].id, slotRows[0].id]);
      }
      return { id: rows[0].id, total, venueId };
    }

    const reviewText = [
      [5, 'Staff were warm and the hall was spotless. Security at the gate made our older guests feel comfortable.'],
      [4, 'Great food and decor. Parking got a little crowded after 8pm but the attendant handled it.'],
      [5, 'Perfect for our kitty group. Housie was set up before we arrived and the tea kept coming!'],
      [4, 'Lovely space and good value. Washrooms were clean all evening.'],
      [3, 'Venue was nice but the sound system cut out twice. Manager apologised and gave a discount.'],
      [5, 'Our team lunch went smoothly. Quiet private hall and the filter coffee was excellent.'],
      [4, 'Big wedding, well managed. Valet parking and the bridal room made the day easier.'],
    ];
    async function completedWithReview(customer, venueIdx, offset, type, guests, reviewIdx) {
      const b = await booking({ customer, venueIdx, offset, slot: 'evening', guests, menu: VENUES[venueIdx].food === 'veg' ? 'veg' : 'both', type, status: 'completed' });
      const [rating, body] = reviewText[reviewIdx];
      await db.query(
        `INSERT INTO reviews (booking_id, venue_id, customer_id, rating, body, created_at)
         VALUES ($1,$2,$3,$4,$5, now() - ($6 || ' days')::interval)`,
        [b.id, b.venueId, users[customer], rating, body, String(-offset - 1)]);
      return b;
    }

    // Demo customer's own history
    await completedWithReview('customer', 0, -40, 'birthday', 80, 0);
    await booking({ customer: 'customer', venueIdx: 1, offset: -12, slot: 'afternoon', guests: 18, menu: 'veg', type: 'kitty-party', addOns: ['games_host', 'cake'], status: 'completed', notes: 'Monthly kitty, housie please.' });
    const accepted = await booking({ customer: 'customer', venueIdx: 4, offset: 14, slot: 'evening', guests: 40, menu: 'both', type: 'birthday', addOns: ['decoration', 'dj'], status: 'accepted', notes: '30th birthday, need a cake table.' });
    await booking({ customer: 'customer', venueIdx: 0, offset: 21, slot: 'evening', guests: 150, menu: 'both', type: 'wedding', addOns: ['photography'], status: 'pending', notes: 'Engagement ceremony.' });
    await booking({ customer: 'customer', venueIdx: 6, offset: 9, slot: 'afternoon', guests: 20, menu: 'veg', type: 'kitty-party', status: 'rejected', reason: 'Back room is closed for renovation that week, sorry!' });
    await booking({ customer: 'customer', venueIdx: 2, offset: 5, slot: 'evening', guests: 50, menu: 'both', type: 'corporate', status: 'cancelled', reason: 'Team offsite postponed.' });

    // Other customers' reviewed events so ratings are not empty
    await completedWithReview('r1', 1, -60, 'kitty-party', 15, 2);
    await completedWithReview('r2', 0, -75, 'corporate', 120, 1);
    await completedWithReview('r3', 4, -30, 'birthday', 35, 4);
    await completedWithReview('r1', 7, -50, 'corporate', 90, 3);
    await completedWithReview('r2', 8, -25, 'kitty-party', 14, 5);
    await completedWithReview('r3', 5, -90, 'wedding', 300, 6);

    // A pending request from another customer on the owner's venue
    await booking({ customer: 'r2', venueIdx: 7, offset: 18, slot: 'afternoon', guests: 60, menu: 'both', type: 'corporate', status: 'pending', notes: 'Quarterly town hall.' });

    // Vendors
    const vendorIds = [];
    for (const [i, v] of VENDORS.entries()) {
      const { rows } = await db.query(
        `INSERT INTO vendors (name, category, city, description, price_min, price_max, price_unit, phone, id_verification,
                              business_verification, police_verification, is_verified, verified_at, verified_by, verification_note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
        [v.name, v.category, v.city, v.desc, v.price[0], v.price[1], v.unit, `+91 97000 0000${i}`, v.id, v.biz, v.police,
          v.verified, v.verified ? daysFromToday(-v.daysAgo) : null, v.verified ? users.admin : null,
          v.verified ? '[Demo data] ID and business documents reviewed during sample onboarding.' : null]);
      vendorIds.push(rows[0].id);
    }
    await db.query('INSERT INTO vendor_bookings (booking_id, vendor_id, notes) VALUES ($1, $2, $3)',
      [accepted.id, vendorIds[1], 'Pastel theme, 40 guests']);

    // Mock payment + a sample dispute on the accepted booking
    await db.query(`INSERT INTO payments (booking_id, amount, status, provider, reference) VALUES ($1, $2, 'failed', 'mock', 'MOCK-SEED0001')`,
      [accepted.id, Math.round(accepted.total * 0.2)]);
    await db.query('INSERT INTO disputes (booking_id, raised_by, reason) VALUES ($1, $2, $3)',
      [accepted.id, users.customer, 'Venue asked for an extra cash deposit for the DJ that was not in the quote.']);
  });

  const { rows } = await pool.query(`SELECT
    (SELECT COUNT(*) FROM venues) venues, (SELECT COUNT(DISTINCT city) FROM venues) cities,
    (SELECT COUNT(*) FROM vendors) vendors, (SELECT COUNT(*) FROM bookings) bookings,
    (SELECT COUNT(*) FROM safety_checks WHERE status='verified') verified,
    (SELECT COUNT(*) FROM safety_checks WHERE status<>'verified') unverified,
    (SELECT COUNT(*) FROM availability) slots`);
  console.log('Seed complete:', rows[0]);
  console.log('\nDemo logins:');
  for (const u of DEMO_USERS.slice(0, 3)) console.log(`  ${u.role.padEnd(9)} ${u.email}  /  ${u.password}`);
}

main()
  .catch((err) => { console.error('Seed failed:', err); process.exitCode = 1; })
  .finally(() => pool.end());
