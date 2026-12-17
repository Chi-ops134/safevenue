# SafeVenue architecture

This page explains how SafeVenue is put together and how it scales. The same code runs in three setups:

| Setup | Command | What runs |
|---|---|---|
| Local development | `npm run dev` | Vite dev server and one API process. Postgres is required, Redis is optional |
| Production-like, one machine | `docker compose up --build` | Nginx load balancer, 2 API instances, Postgres and Redis |
| Cloud | Vercel + Render (`client/vercel.json`, `render.yaml`) | Static frontend on Vercel's CDN, API on Render with managed Postgres and Redis |

## Request flow

```mermaid
flowchart LR
    U[Browser] -->|HTML, JS, CSS| CDN[Vercel CDN / Nginx static]
    U -->|/api/*| LB[Load balancer<br/>Nginx least_conn or Render LB]
    LB --> A1[API instance 1]
    LB --> A2[API instance 2]
    LB -.-> AN[API instance N]
    A1 & A2 & AN --> PG[(PostgreSQL<br/>source of truth)]
    A1 & A2 & AN --> R[(Redis<br/>rate limits + cache)]
    A1 & A2 & AN --> S[(File storage<br/>local volume, or S3 later)]
```

## Why it scales horizontally

- **Stateless API.** Auth uses signed JWTs, so no session lives in an API process. Any instance can serve any request, and you can add instances behind the load balancer.
- **Shared rate limits.** With `REDIS_URL` set, `express-rate-limit` stores counters in Redis (`sv:rl:*`). A client can't get around the limit by landing on a different instance. Without Redis, each process counts on its own.
- **Shared cache.** Public, read-heavy endpoints (`/api/meta`, venue search, venue detail, vendors) go through a read-through cache in Redis (`sv:cache:*`) with a 20 to 60 second TTL. Any successful write clears the cache, so stale data can't hang around. Signed-in requests are never cached. Responses carry an `X-Cache: HIT|MISS` header.
- **Correctness lives in the database, not the instance.** Double booking is prevented by `UNIQUE (venue_id, date, slot)` plus an atomic `UPDATE … WHERE status = 'open'`, so two instances accepting at the same moment still can't both win. The "no unsourced safety badge" rule is a `CHECK` constraint.
- **Connection pooling.** Each instance keeps a bounded `pg` pool (`DB_POOL_MAX`). Plan for instances × pool size to stay below Postgres `max_connections`. Add PgBouncer if you go past that.

## Load balancer (Nginx)

`client/nginx.conf` is baked into the `web` image:

- `least_conn` balancing across `api1` and `api2`, with passive health checks (`max_fails=3 fail_timeout=15s`). `proxy_next_upstream` retries a failed request on the other instance.
- An edge rate limit of `20 r/s` per IP with a burst of 40. This sits in front of the API's own per-route limits.
- `X-Request-Id` is generated at the edge and logged by every API instance. Each response also carries `X-Served-By`, so you can see which instance answered.
- Keep-alive connections to the upstreams, gzip, long caching for hashed `/assets/*`, and SPA fallback to `index.html`.

## Rate limits

| Layer | Limit | Scope |
|---|---|---|
| Nginx | 20 req/s, burst 40 | per IP, all `/api/*` |
| API general | 600 req/min (`API_RATE_LIMIT_PER_MIN`) | per IP |
| Login / register | 10 failed attempts / 15 min | per IP (successful logins don't count) |
| Bookings + mock payments | 20 / hour | per IP |

## Health, readiness and shutdown

- `GET /api/health` is liveness: the process is up. Docker's `HEALTHCHECK` uses it.
- `GET /api/ready` is readiness: Postgres responds and Redis is OK (or turned off). It returns 503 otherwise. Render's `healthCheckPath` uses it, so a broken instance gets no traffic.
- On `SIGTERM` the API stops accepting new connections, finishes in-flight requests, then closes its Postgres and Redis connections. That allows zero-downtime deploys. `keepAliveTimeout` is set above typical load balancer idle timeouts to avoid random 502s.

## Frontend performance

- The Three.js hero is a separate lazy-loaded chunk (`VenueScene`). The rest of the site never waits for it.
- The scene pauses when it's scrolled out of view or the tab is hidden. It uses lower quality with no bloom on small or low-core devices, shows a single still frame when `prefers-reduced-motion` is on, and falls back to a CSS gradient if WebGL isn't available.
- Signed-in areas (customer, owner and admin dashboards) are code-split routes. React and the router sit in their own long-cached chunk.

## Verified locally

These were checked in the build environment with the same Nginx config, 2 API instances and Redis:

- Requests spread across `api1` and `api2` (seen in `X-Served-By`).
- The second identical search returns `X-Cache: HIT` from Redis.
- 10 failed logins spread across both instances, then the 11th gets `429`, so the limit really is shared.
- With `api1` stopped, every request goes to `api2` and still returns 200, and `api1` logs a graceful shutdown.
- All 38 smoke-test checks pass through the load balancer.

The `docker compose` image builds themselves couldn't be run in that sandbox because `npm install` inside a container had no network there. On a normal machine with Docker Desktop, `docker compose up --build` builds them.

## Next steps for real traffic

- Move uploads to S3 or R2 by adding a driver in `server/src/lib/storage.js`. A local volume only works on one machine.
- Add PgBouncer, and read replicas for search if reads dominate.
- Send structured logs and metrics (for example OpenTelemetry) to a hosted backend.
- Replace the "clear the whole cache on any write" rule with keyed invalidation once write volume grows.
