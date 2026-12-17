// Captures read-only API data from a running, freshly seeded API into src/demo/demo-data.json
// for the static "preview" build (npm run build:preview). Usage: node scripts/snapshot-demo.mjs
import fs from 'node:fs/promises';

const API = process.env.API_URL || 'http://localhost:4000/api';
const get = async (p) => (await fetch(API + p)).json();
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const meta = await get('/meta');
const list = await get('/venues?limit=50&sort=newest');
const venues = {};
const today = new Date();
const to = new Date(today.getTime() + 120 * 86400000);
for (const card of list.items) {
  venues[card.id] = {
    card,
    detail: await get(`/venues/${card.id}`),
    availability: (await get(`/venues/${card.id}/availability?from=${iso(today)}&to=${iso(to)}`)).slots,
    reviews: (await get(`/venues/${card.id}/reviews`)).items,
  };
}
const vendors = (await get('/vendors?limit=50')).items;
await fs.mkdir('src/demo', { recursive: true });
await fs.writeFile('src/demo/demo-data.json', JSON.stringify({ capturedAt: iso(today), meta, venues, vendors }));
console.log(`Captured ${list.items.length} venues and ${vendors.length} vendors`);
