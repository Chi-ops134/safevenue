# SafeVenue

A full-stack marketplace for booking venues for weddings, birthdays, kitty parties and corporate events. You get real slot availability, booking requests, a vendor marketplace, and a **transparent safety checklist**: every safety badge says who stated it, how it was checked and when.

> Safety information is provided by the venue and verified on the date shown. It is not a guarantee.

**Highlights:** a Three.js 3D animated hero (an evening garden venue, built in code), a Redis-backed shared rate limit and cache, an Nginx load balancer across API instances, health/readiness checks, graceful shutdown, and one-click deploy configs for Vercel + Render. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Stack:** React 18 + Vite + Three.js + React Router + Axios + plain CSS · Node.js + Express · PostgreSQL (`pg`, parameterized SQL) · JWT + bcrypt · Multer (local uploads) · Zod validation · mock payments only.

---

## Quick start

Requirements: **Node.js 20+** and **PostgreSQL 13+**.

```bash
# 1. Create a database and user (once)
psql -U postgres -c "CREATE USER safevenue WITH PASSWORD 'safevenue' CREATEDB;"
psql -U postgres -c "CREATE DATABASE safevenue OWNER safevenue;"

# 2. Environment files
cp server/.env.example server/.env     # then set JWT_SECRET to a long random string
cp client/.env.example client/.env

# 3. Install, create tables, load demo data
npm install
npm run db:setup        # = db:migrate + db:seed

# 4. Run API (http://localhost:4000) and web app (http://localhost:5173) together
npm run dev
```

No local PostgreSQL? One option is Docker:
`docker run -d --name safevenue-db -e POSTGRES_USER=safevenue -e POSTGRES_PASSWORD=safevenue -e POSTGRES_DB=safevenue -p 5432:5432 postgres:16`

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Customer | `customer@safevenue.test` | `Customer@123` |
| Venue owner | `owner@safevenue.test` | `Owner@123` |
| Admin | `admin@safevenue.test` | `Admin@123` |

The login page also has a "Demo accounts" helper. The seed adds three extra reviewer accounts (password `Reviewer@123`) so venues have ratings from completed bookings.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | API (with `node --watch`) and Vite dev server together |
| `npm run db:migrate` | Applies new SQL files in `server/db/migrations` (tracked in `schema_migrations`) |
| `npm run db:seed` | **Wipes** app tables and loads demo data |
| `npm run db:setup` | Migrate and seed |
| `npm run test:smoke -w server` | 38 end-to-end API checks against a running, freshly seeded API (it creates data, so re-seed after) |
| `npm run build` | Production build of the frontend into `client/dist` |
| `npm start` | API without watch mode |

### Run the production-like stack (Docker)

```bash
docker compose up --build -d          # Nginx :8080 -> api1 + api2 -> Postgres + Redis
docker compose run --rm migrate       # first time: tables + demo data
open http://localhost:8080
```

### Deploy: Vercel (frontend) + Render (API, Postgres, Redis)

1. Push this repo to GitHub.
2. **Render:** New → Blueprint → choose the repo. `render.yaml` creates `safevenue-api`, `safevenue-db` and `safevenue-redis`. When asked for `CLIENT_ORIGIN`, enter your Vercel URL (you can fill it in after step 3). The first boot runs migrations and loads demo data into the empty database.
3. **Vercel:** Add New → Project → choose the repo, set **Root Directory** to `client`, and add the env var `VITE_API_URL=https://<your-render-service>.onrender.com`. Deploy.
4. Back on Render, set `CLIENT_ORIGIN=https://<your-project>.vercel.app` and redeploy.

On free plans, Render spins the API down when it's idle (the first request after that takes about 30 to 60 seconds). Free Postgres databases expire after a while, so check Render's current free-tier terms.

---

## Environment variables

**`server/.env`**

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | API port |
| `NODE_ENV` | `development` | In `production`, a weak `JWT_SECRET` is refused and error details are hidden |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Origins allowed by CORS (comma-separated, e.g. `http://localhost:5173,https://safevenue.vercel.app`) |
| `DATABASE_URL` | `postgres://safevenue:safevenue@localhost:5432/safevenue` | PostgreSQL connection string |
| `JWT_SECRET` | none, required | Token signing secret |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `BCRYPT_ROUNDS` | `10` | Password hashing cost |
| `STORAGE_DRIVER` | `local` | Upload storage driver (see below) |
| `UPLOAD_DIR` | `uploads` | Folder for local uploads, served at `/uploads` |
| `MAX_UPLOAD_MB` | `5` | Max size per image |
| `REDIS_URL` | empty | Optional. Shares rate limits and the response cache across API instances |
| `DB_POOL_MAX` | `10` | Postgres connections per API instance |
| `CACHE_TTL_SECONDS` | `30` | Default TTL for cached public GET responses |
| `INSTANCE_ID` | hostname | Shown in the `X-Served-By` header and logs |
| `SEED_IF_EMPTY` | empty | `true` = `bootstrap.js` loads demo data into an empty database (used on Render) |
| `LOGIN_RATE_LIMIT_PER_15MIN` | `10` | Failed login/register attempts per IP per 15 min |
| `BOOKING_RATE_LIMIT_PER_HOUR` | `20` | Booking and payment requests per IP per hour |

**`client/.env`**

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_URL` | `http://localhost:4000` | Where the frontend calls the API. Set it to an empty value when Nginx serves both on one origin |

---

## Folder structure

```
safevenue/
├── package.json                 # npm workspaces + `npm run dev` (concurrently)
├── docs/                      # ARCHITECTURE.md, INTERVIEW_GUIDE.md, screenshots/
├── docker-compose.yml         # Nginx LB + 2 APIs + Postgres + Redis
├── render.yaml                # Render blueprint (API, Postgres, Redis)
├── server/
│   ├── .env.example
│   ├── db/migrations/001_init.sql   # full schema
│   ├── uploads/                     # local image storage (dev)
│   └── src/
│       ├── index.js / app.js        # bootstrap, helmet, CORS, rate limits, routes
│       ├── lib/                     # config, db pool, catalog, zod schemas, serializers, storage driver
│       ├── middleware/              # auth (JWT + roles), validate, rateLimit, upload, error
│       ├── routes/                  # auth, meta, venues, bookings, owner, vendors, reviews, payments, admin
│       └── scripts/                 # migrate.js, seed.js, smoke-test.js
└── client/
    ├── .env.example
    └── src/
        ├── lib/                     # axios client, auth context, meta context, useFetch, formatters
        ├── components/              # Layout, ProtectedRoute, SafetyChecklist, AvailabilityCalendar, VendorBadges, States…
        ├── pages/                   # Home, Search, VenueDetail, KittyParty, Vendors, SafetyPromise, Login, Register
        │   ├── customer/            # Dashboard, BookingDetail (shared with owner/admin)
        │   ├── owner/               # OwnerDashboard, VenueForm, ManageVenue
        │   └── admin/               # AdminDashboard
        └── styles/app.css           # mobile-first CSS
```

---

## Database

Tables: `users`, `event_types`, `venues`, `venue_event_types` (join), `venue_images`, `venue_amenities`, `safety_checks`, `availability`, `bookings`, `vendors`, `vendor_bookings`, `reviews`, `payments`, `disputes`.

The key rules are enforced by the database, not only by the code:

- **No double booking.** `availability` has `UNIQUE (venue_id, date, slot)`. Accepting a booking claims the slot with an atomic `UPDATE … WHERE status = 'open'`. On top of that, a partial unique index on `bookings (venue_id, event_date, slot) WHERE status IN ('accepted','completed')` blocks a second live booking for the same slot.
- **No unsourced safety badges.** The `verified_requires_evidence` CHECK constraint rejects any `safety_checks` row with `status = 'verified'` that lacks `verified_at`, `verification_method` and a non-empty `evidence_note`. Vendors have a similar constraint (`vendor_verified_requires_source`).
- One review per booking (`reviews.booking_id UNIQUE`), rating `1–5`.
- `payments.provider` can only be `'mock'`.
- Indexes on `LOWER(venues.city)`, `LOWER(vendors.city)`, `availability.date` and `bookings.event_date`, plus foreign keys everywhere.

### Seed data

- 10 venues across Mumbai, Delhi and Bengaluru (9 approved and 1 pending, so the admin queue has something in it).
- 5 vendors (catering, decoration, cake, DJ, photography) with mixed verification levels.
- 4 event types: wedding, birthday, kitty party, corporate.
- A mix of verified, claimed, not available and not provided safety checks.
- 60 days of open slots, plus bookings in every status, reviews, a mock payment and an open dispute.

**Honesty note:** every venue, vendor and person in the seed is fictional. Seeded "verified" records are clearly labelled `[Demo data]` in their evidence notes, and venue photos are generated placeholders marked "DEMO PHOTO PLACEHOLDER". Replace all seed data before any real launch.

---

## How the main features work

- **Roles:** `customer` and `owner` can register; `admin` can only be created in the database or seed. Protected routes exist on both sides: `requireAuth(...roles)` on the API and `<ProtectedRoute roles>` in React.
- **Search:** filter by city, event type, date (venue has an open slot that day), guest count, max budget per head, veg/non-veg, parking and indoor/outdoor. Sort by rating, price or capacity, with pagination. Only approved venues show up.
- **Booking flow:** the customer picks an open slot on the calendar, then guests, menu, event type, add-ons and notes. The server re-validates everything (capacity, food type, event type, slot still open) and computes the estimate itself. Several customers can *request* the same slot. When the owner accepts one, the slot becomes booked and the other pending requests are auto-rejected with a reason. Rejections need a reason. Owners can mark a booking completed on or after the event date, and customers can cancel pending or accepted bookings, which reopens the slot.
- **Contact privacy:** public APIs never return phone numbers or emails. Venue, customer and vendor phone numbers appear on the booking page only once the booking is `accepted` (or `completed`).
- **Safety layer:** owners can only set a check to *claimed* or *not available*. Only admins can verify, and they must give a date (not in the future), a method (site visit, document review or video walkthrough) and an evidence note, all shown publicly. If an owner edits a verified check, it loses its verification. Verifications older than a year are flagged as possibly out of date.
- **Vendors:** separate ID, business and police verification levels, with police verification shown as "Not available" where it doesn't apply. The overall "SafeVenue verified" badge needs a note and is stamped with its date. Customers can attach vendors to pending or accepted bookings.
- **Reviews:** only from the customer of a `completed` booking, once per booking. Admins can hide or unhide them.
- **Mock payments:** a 20% advance on accepted bookings. It is recorded with a `MOCK-…` reference, and you can simulate a failure. No gateway is called and no money moves.
- **Admin panel:** counts for users, venues, bookings, pending verifications and open disputes, plus venue approval and rejection, featured venues, safety verification, vendor verification, all bookings, dispute resolution and review moderation.

### Uploads: local now, cloud later

`server/src/lib/storage.js` defines a driver with `save(file, folder) → { url }` and `remove(url)`. Routes only call that interface. To move to S3 or R2, add a driver there (for example with `@aws-sdk/client-s3`), set `STORAGE_DRIVER=s3`, and nothing else changes. Uploads are limited to JPG, PNG and WEBP up to `MAX_UPLOAD_MB`, kept in memory and then written out by the driver.

### Security checklist

- bcrypt password hashing (`bcryptjs`, a pure-JS bcrypt, so there's no native build step), with similar login timing for unknown emails
- Zod validation on every body, query and URL parameter
- Parameterized SQL only (`$1, $2…`), never string-built user input
- Rate limits on login/register, bookings and payments, plus a general API limit
- No phone numbers or emails in public responses (the smoke test checks this)
- Secrets in `.env` (git-ignored), `.env.example` committed
- CORS locked to `CLIENT_ORIGIN`, `helmet` headers, 100 kb JSON body limit

---

## API routes

All routes are prefixed with `/api`. 🔒 = needs `Authorization: Bearer <token>`.

**Auth & meta**

| Method | Route | Who |
|---|---|---|
| POST | `/auth/register` `{name,email,phone?,password,role: customer|owner}` | public (rate limited) |
| POST | `/auth/login` `{email,password}` | public (rate limited) |
| GET | `/auth/me` | 🔒 any |
| GET | `/meta` (event types, cities, slots, add-ons, kitty packages, safety labels, disclaimer) | public |
| GET | `/health` | public |

**Venues (public)**

| Method | Route |
|---|---|
| GET | `/venues?city&eventType&date&guests&budget&food=veg|non_veg&parking=true|false&setting=indoor|outdoor&q&featured&sort=rating|price_asc|price_desc|capacity|newest&page&limit` |
| GET | `/venues/:id` (detail, images, amenities, safety checklist with sources) |
| GET | `/venues/:id/availability?from&to` |
| GET | `/venues/:id/reviews` |

**Bookings (customer)**

| Method | Route |
|---|---|
| POST | 🔒 `/bookings` `{venueId,date,slot,guestCount,menuPreference,eventTypeId,addOns[],notes?}` (rate limited) |
| GET | 🔒 `/bookings/mine` |
| GET | 🔒 `/bookings/:id` (customer, venue owner or admin; contacts only after acceptance) |
| POST | 🔒 `/bookings/:id/cancel` `{reason?}` |
| POST | 🔒 `/bookings/:id/vendors` `{vendorId,notes?}` · DELETE `/bookings/:id/vendors/:vendorId` |
| POST | 🔒 `/bookings/:id/disputes` `{reason}` (customer or owner) |
| POST | 🔒 `/reviews` `{bookingId,rating,body}` |
| POST | 🔒 `/payments/mock` `{bookingId, simulate?: success|failure}` (rate limited) |

**Vendors (public)**: `GET /vendors?city&category&verified&page&limit` · `GET /vendors/:id`

**Owner** (🔒 role `owner`)

| Method | Route |
|---|---|
| GET / POST | `/owner/venues` |
| GET / PUT | `/owner/venues/:id` |
| POST | `/owner/venues/:id/images` (multipart `images`, up to 6) · DELETE `/owner/venues/:id/images/:imageId` |
| PUT | `/owner/venues/:id/safety/:type` `{status: claimed|not_available, ownerNote?}` |
| GET | `/owner/venues/:id/availability?from&to` |
| POST | `/owner/venues/:id/availability` `{from,to,slots[],weekdays?[]}` |
| PATCH | `/owner/availability/:id` `{status: open|blocked}` · DELETE `/owner/availability/:id` |
| GET | `/owner/bookings?status` |
| POST | `/owner/bookings/:id/decision` `{action: accept}` / `{action: reject, reason}` / `{action: complete}` |

**Admin** (🔒 role `admin`)

| Method | Route |
|---|---|
| GET | `/admin/stats` |
| GET | `/admin/venues?status` · POST `/admin/venues/:id/review` `{action: approve}` / `{action: reject, reason}` · PATCH `/admin/venues/:id/featured` |
| GET | `/admin/safety-checks?status&venueId` · PUT `/admin/safety-checks/:id` `{status: verified, verifiedAt, verificationMethod, evidenceNote}` or `{status: claimed|not_available}` |
| GET | `/admin/vendors` · PUT `/admin/vendors/:id` `{idVerification,businessVerification,policeVerification,isVerified,verificationNote?}` |
| GET | `/admin/bookings?status` |
| GET | `/admin/disputes?status` · POST `/admin/disputes/:id/resolve` `{resolution}` |
| GET | `/admin/reviews` · PATCH `/admin/reviews/:id` `{hidden, reason?}` |

Errors always look like `{ "error": "message", "details"?: [{ "field", "message" }] }`.

---

## Screenshots

**3D animated hero (Three.js)**

![3D hero](docs/screenshots/00-hero-3d.png)

| | |
|---|---|
| Mobile hero ![Mobile hero](docs/screenshots/00-hero-3d-mobile.png) | |
| Home ![Home](docs/screenshots/01-home.png) | Search ![Search](docs/screenshots/02-search.png) |
| Venue detail and safety checklist ![Venue](docs/screenshots/03-venue-detail.png) | Booking form ![Booking](docs/screenshots/06-booking-form.png) |
| Kitty party packages ![Kitty](docs/screenshots/04-kitty.png) | Vendors ![Vendors](docs/screenshots/05-vendors.png) |
| Customer dashboard ![Dashboard](docs/screenshots/08-customer-dashboard.png) | Accepted booking, contacts and mock payment ![Accepted](docs/screenshots/14-customer-accepted-paid.png) |
| Owner availability ![Availability](docs/screenshots/13-owner-availability.png) | Owner accepts a request ![Owner](docs/screenshots/11-owner-accepted.png) |
| Admin dashboard ![Admin](docs/screenshots/15-admin-venues.png) | Admin safety verification ![Admin safety](docs/screenshots/16-admin-safety.png) |
| Mobile venue page ![Mobile](docs/screenshots/22-mobile-venue.png) | |

---

## Known limitations / next steps

- The map is a placeholder with a Google Maps link. There is no embedded map yet.
- No email or SMS notifications. Status changes show up in the dashboards.
- Tokens are stored in `localStorage`. For production, consider httpOnly cookies with CSRF protection.
- The rate limiter uses in-memory storage. With several API instances, use a shared store such as Redis.
- Dates use the server's `CURRENT_DATE` and UTC dates. Add explicit time-zone handling (for example Asia/Kolkata) before going live.
- There are no unit tests yet. `smoke-test.js` covers the main API flows end to end.
