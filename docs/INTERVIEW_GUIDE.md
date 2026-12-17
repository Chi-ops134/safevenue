# SafeVenue: project explained (for interviews)

Plain-English notes so you can explain every part of this project with confidence.

---

## 1. The 30-second pitch

> "SafeVenue is a full-stack marketplace for booking venues for weddings, birthdays, kitty parties and corporate events. Customers search venues with real date availability and request bookings. Venue owners manage slots and accept or reject requests, and admins verify venues, vendors and safety checks. The unique part is a **transparent safety layer**: every safety badge shows who verified it, how, and on what date, and the database itself refuses a 'verified' badge without evidence. I built it with React, Three.js, Node/Express, PostgreSQL and Redis, put it behind an Nginx load balancer with two API instances, Dockerized it, and set it up to deploy on Vercel and Render."

---

## 2. What I used and why

| Layer | Technology | Why I chose it |
|---|---|---|
| Frontend | **React 18 + Vite** | Component-based UI; Vite gives a fast dev server and an optimized build |
| Routing | **React Router** | Separate pages, plus protected routes by role |
| HTTP | **Axios** | Interceptors attach the JWT to every request and handle 401s in one place |
| 3D | **Three.js** (WebGL) | Animated 3D hero scene drawn in code, with no heavy 3D model files |
| Styling | **Plain CSS**, mobile-first | Full control and no extra library. Media queries scale it up to desktop |
| Backend | **Node.js + Express** | Simple, fast REST API, with the same language as the frontend |
| Database | **PostgreSQL** with `pg` | Relational data (users → venues → bookings) needs joins, constraints and transactions |
| Validation | **Zod** | Checks every request body, query and URL parameter on the server |
| Auth | **JWT + bcrypt** | Stateless login tokens. Passwords are stored only as bcrypt hashes |
| Cache / limits | **Redis** | Rate limits and cache shared by every API instance |
| Load balancer | **Nginx** | Spreads traffic over 2 API instances and fails over if one dies |
| Containers | **Docker + docker-compose** | The whole stack runs with one command, the same on any machine |
| Hosting | **Vercel** (frontend), **Render** (API, Postgres, Redis) | Free tiers, Git-based deploys |

---

## 3. Folder map: where each thing lives

```
server/
  db/migrations/001_init.sql   ← all tables, constraints, indexes
  src/index.js                 ← starts the server, graceful shutdown
  src/app.js                   ← middleware order: request-id, helmet, CORS, compression, cache, rate limit, routes
  src/lib/db.js                ← Postgres pool + withTransaction()
  src/lib/redis.js, cache.js   ← optional Redis, read-through cache
  src/lib/schemas.js           ← every Zod validation rule
  src/lib/serializers.js       ← shapes API output (builds the safety "source" text)
  src/middleware/auth.js       ← JWT check + role check: requireAuth('admin')
  src/middleware/rateLimit.js  ← login / booking / general limits (Redis-backed)
  src/routes/*.js              ← auth, venues, bookings, owner, vendors, reviews, payments, admin
  src/scripts/                 ← migrate, seed, bootstrap (deploy), smoke-test (38 API checks)
client/
  src/main.jsx, App.jsx        ← app entry + routes (dashboards are lazy-loaded)
  src/lib/api.js               ← Axios instance + token handling
  src/lib/auth.jsx             ← login state (React Context)
  src/lib/useFetch.js          ← one hook giving loading / error / data everywhere
  src/components/three/        ← VenueScene.js (Three.js scene) + HeroCanvas.jsx (mount, pause, fallback)
  src/components/              ← SafetyChecklist, AvailabilityCalendar, VenueCard, ProtectedRoute…
  src/pages/                   ← Home, Search, VenueDetail, KittyParty, Vendors, customer/, owner/, admin/
  nginx.conf, Dockerfile       ← production web image + load balancer
docker-compose.yml, render.yaml, client/vercel.json
```

---

## 4. How one request flows (explain this step by step)

Example: **a customer requests a booking.**

1. The customer picks a green date on the calendar, then guests, menu and add-ons, and clicks **Request booking**.
2. React calls `api.post('/bookings', …)`. The Axios interceptor adds `Authorization: Bearer <JWT>`.
3. **Nginx** receives `/api/bookings`, applies the edge rate limit, adds an `X-Request-Id`, and forwards the request to the least busy API instance.
4. In Express: **`requireAuth('customer')`** verifies the JWT and the role, then **`bookingLimiter`** counts the request in Redis, then **`validate(bookingSchema)`** checks the body with Zod.
5. The route handler checks the business rules: the venue is approved, guests fit its capacity, the menu matches, the event type is allowed, and the slot exists and is still open. The **server** calculates the price, so the client can't fake it.
6. It inserts the booking with **parameterized SQL** (`$1, $2…`), so SQL injection isn't possible. The status is `pending`.
7. **Owner accepts:** inside a **transaction**, `UPDATE availability SET status='booked' WHERE … AND status='open'`. If no row changes, someone else got the slot, so the API returns 409. Other pending requests for that slot are auto-rejected with a reason.
8. Phone numbers become visible to both sides only now, because the status is `accepted`.

---

## 5. Database design (key points)

- **14 tables:** users, event_types, venues, venue_event_types, venue_images, venue_amenities, safety_checks, availability, bookings, vendors, vendor_bookings, reviews, payments, disputes.
- **No double booking, three layers deep:** a `UNIQUE (venue_id, date, slot)` on availability, an atomic conditional `UPDATE` when accepting, and a partial unique index on live bookings.
- **No fake safety claims:** a `CHECK` constraint means a `verified` row must have a date, a method and an evidence note. Owners can only *claim* a check. Only an admin can verify it, and if the owner edits a verified check, the verification is removed.
- **Indexes** on city and dates for fast search. Foreign keys everywhere.
- **Reviews:** one per booking (`UNIQUE booking_id`), and only once the booking is `completed`.

---

## 6. Security checklist (say these out loud)

1. Passwords are hashed with **bcrypt**. Login takes about the same time whether or not the email exists.
2. **JWT** auth with **role-based access**, on both the backend (middleware) and the frontend (protected routes).
3. **Zod validation** on every input, done on the server.
4. **Parameterized queries** only, so no SQL injection.
5. **Rate limiting** on login, bookings and the whole API. It's shared through Redis, so switching instances doesn't get around it.
6. **CORS** allows only the frontend's origin. **Helmet** sets security headers.
7. **Privacy:** public APIs never return emails or phone numbers. The smoke test checks this.
8. Secrets live in **`.env`**, which is git-ignored. Only `.env.example` is committed.
9. **Uploads** accept JPG, PNG or WEBP only, with a size limit and a path-traversal guard.

---

## 7. System design: how it scales

```
Browser → Nginx (load balancer, edge rate limit)
            ├─ API instance 1 ─┐
            └─ API instance 2 ─┼─→ PostgreSQL (source of truth)
                               └─→ Redis (rate limits + cache)
```

- **Stateless API:** login state lives in the JWT, so any instance can answer any request. To scale, add instances.
- **Load balancing:** Nginx uses `least_conn` with health-based failover. I tested it by stopping one instance: all traffic moved to the other with zero errors.
- **Caching:** public GETs such as search and venue details are cached in Redis for 20 to 60 seconds. You can see `X-Cache: HIT/MISS` in the response headers. Any write clears the cache, so data never goes stale.
- **Health checks:** `/api/health` checks the process is alive. `/api/ready` also checks the database and Redis, and the load balancer stops sending traffic to an instance that isn't ready.
- **Graceful shutdown:** on deploy, the server finishes in-flight requests before it exits, so users see no downtime.
- **Next steps at real scale:** S3 for uploads, PgBouncer and read replicas, and monitoring with OpenTelemetry.

---

## 8. The 3D hero (Three.js)

- The scene is built **entirely in code**: a domed pavilion, banquet tables, about 300 twinkling fairy-light bulbs, floating lanterns, falling marigold petals and a gradient dusk sky.
- **Performance tricks:**
  - `InstancedMesh` draws hundreds of objects in one draw call.
  - The 3D code is a **lazy-loaded chunk**, so the page loads first.
  - Rendering **pauses when the scene is off screen** or the tab is hidden.
  - Weaker devices get lower quality.
  - Bloom glow comes from post-processing.
- **Accessibility:** with "reduce motion" turned on, it shows a still frame. Without WebGL, it falls back to a CSS gradient. The canvas is `aria-hidden`.

---

## 9. Testing I did

- **`npm run test:smoke`**: 38 automated API checks covering auth, roles, search, double-booking protection, contact privacy, payments, reviews, safety rules and admin. All pass, including when run **through the load balancer**.
- **Browser end-to-end** with a headless Chrome script: book, then accept, then pay, then review, then verify. No console errors, and no horizontal scrolling on mobile.
- **Load balancer test:** traffic was spread over both instances. 10 failed logins then gave a 429, which proves the limit is shared. Stopping one instance caused no errors.

---

## 10. How I built it, in order (your story)

1. Read the requirements and listed the roles, modules and rules.
2. **Designed the database first:** tables, relations, and constraints for double booking and safety evidence.
3. Built the **Express API** module by module (auth, then venues, bookings, owner, vendors, reviews, payments, admin), with Zod validation and middleware.
4. Wrote the **seed script** (10 venues, 3 cities, 5 vendors, demo users) and the **smoke test**.
5. Built the **React frontend**: layout and auth, then search, venue page, booking flow and dashboards, with loading, empty and error states everywhere.
6. Added the **Three.js hero** and polished the UI with scroll animations.
7. Added **system design**: Redis, caching, Nginx load balancer, health checks, graceful shutdown.
8. **Dockerized** it with docker-compose and wrote the **deploy configs** for Vercel and Render.
9. Tested everything again and wrote the docs.

---

## 11. Likely interview questions and short answers

**Q: How do you stop two people booking the same slot?**
A: There's a unique constraint on (venue, date, slot), and when a booking is accepted the slot is claimed with an atomic `UPDATE … WHERE status='open'` inside a transaction. If two accepts race, only one row update succeeds and the other gets a 409.

**Q: Why PostgreSQL rather than MongoDB?**
A: The data is relational (users, venues, bookings, reviews), and I needed transactions, foreign keys and CHECK constraints to enforce rules like "verified needs evidence".

**Q: Why JWT?**
A: It's stateless, so any API instance can verify a token without shared session storage. That's what makes horizontal scaling simple.

**Q: How does rate limiting work with 2 servers?**
A: The counters live in Redis, so both instances share them. Without that, a user could double the limit by hitting both servers.

**Q: How does the cache stay correct?**
A: Short TTLs, and any successful write clears the cache. Signed-in requests are never cached.

**Q: How would you scale to 1 million users?**
A: More API instances behind the load balancer, PgBouncer and read replicas, a CDN for assets, S3 for images, a Redis cluster, queues for emails and notifications, and monitoring.

**Q: How did you make the 3D scene fast?**
A: Instanced meshes, a lazy-loaded chunk, pausing when it's off screen, lower quality on weak devices, and a reduced-motion fallback.

**Q: What would you improve?**
A: A real payment gateway with webhooks, email/SMS notifications, httpOnly cookie auth, S3 uploads, an embedded map and unit tests.

---

## 12. Be honest about these (it builds trust)

- Payments are a **mock** flow: no real gateway, no real money.
- The demo venues, vendors and people are **fictional**. Seeded verifications are labelled "[Demo data]".
- The map is a placeholder with a Google Maps link.
- On free hosting, the API sleeps when idle, so the first request can take 30 to 60 seconds.
