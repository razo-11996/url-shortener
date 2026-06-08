# URL Shortener (Bitly-style)

A production-style URL shortener: distributed ID generation, write-through
Redis cache, click analytics, expiration, and per-IP rate limiting.
Not a `Math.random().toString(36)` toy.

## Problem statement

Shorten arbitrary URLs to short, opaque slugs (e.g. `s.io/aB3xQ7`) and
redirect on resolution with sub-10ms p99 latency at read time. Resolutions
greatly outnumber creations (typical: 1000:1), so the read path must be cache-hot
and the write path must produce **globally unique, non-guessable, short** slugs
across N application instances without coordination per request.

## Architecture

```mermaid
flowchart LR
    U[User] -->|GET /:slug| API[API node]
    API -->|HIT| R[(Redis cache)]
    API -.->|MISS| PG[(Postgres)]
    PG -.-> API
    API -->|fire-and-forget| Q[(Click event stream)]
    Q --> W[Analytics worker]
    W --> PG

    subgraph write path
        C[Client] -->|POST /shorten| API
        API -->|reserve range| IDGEN[ID generator]
        IDGEN --> PG
    end
```

- **Read path:** Redis hit → 301 redirect. Miss → Postgres → backfill cache.
- **Write path:** ID generator allocates a range from Postgres (batched),
  Base62-encodes to slug, writes Postgres + Redis.
- **Analytics:** click events are appended to a Redis stream and consumed
  asynchronously — never blocks the redirect.

See [`docs/architecture.md`](./docs/architecture.md) for ID generation details.

## Features

- **Shorten** arbitrary URLs (`POST /shorten`)
- **Resolve** with 301 redirect (`GET /:slug`)
- **Custom slugs** (optional, validated for collisions)
- **Expiration** (`expiresAt` per link; expired links return 410)
- **Click tracking** (timestamp, IP-hash, user-agent, referrer)
- **Analytics** (`GET /links/:slug/stats` — total + last 7 days)
- **Per-IP rate limiting** on `POST /shorten` (Redis-backed)
- **Distributed ID generation** (Postgres-allocated 64-bit ID ranges → Base62)
- **Cache** Redis read-through with TTL = min(link TTL, 24h)

## API

```
POST   /shorten              { url, customSlug?, expiresAt? } -> { slug, shortUrl }
GET    /:slug                301 to original URL
GET    /links/:slug/stats    { totalClicks, last7d, byReferrer, byCountry? }
DELETE /links/:slug          soft-delete (returns 410 after)
GET    /health
GET    /metrics
```

## Tradeoffs

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Slug generation | Postgres-allocated ID range → Base62 | UUID, hash | Short slugs, no collisions, no coordination per request |
| Cache strategy | Read-through, TTL 24h | Write-through, write-behind | Slug→URL is immutable until delete; TTL covers expiry |
| Click analytics | Async via Redis stream | Synchronous Postgres INSERT | Redirect must stay sub-10ms; analytics is best-effort |
| ID space | 64-bit | 128-bit | 64-bit Base62 → ~11 chars max; we cap at 7 chars by mod-encoding |
| Expiration enforcement | At read time | Background sweeper | Read-time check avoids extra worker; expired keys evict naturally |

## Scaling considerations

- **Reads:** Redis sustains ~100k ops/s/node. Beyond that, add read replicas
  for Redis (slugs are immutable so eventual consistency is fine).
- **Writes:** ID-range batching means one Postgres write per ~1000 short-links
  for ID allocation — write throughput limited by URL persistence, not by ID gen.
- **Click stream:** Redis stream consumer group means N analytics workers can
  scale independently of API nodes.
- **Hot slugs:** popular links are cache-hot by definition. No special handling
  needed below ~10k QPS per slug; above that, replicate or pin to local LRU.
- **Cold start:** new app instance hits Postgres for the first miss per slug;
  this is acceptable because resolutions follow a Zipf distribution.

## Benchmarks

See [`docs/benchmarks.md`](./docs/benchmarks.md).

| Path | p50 (ms) | p99 (ms) | RPS |
|---|---|---|---|
| `GET /:slug` (cache hit) | _TBD_ | _TBD_ | _TBD_ |
| `GET /:slug` (cache miss) | _TBD_ | _TBD_ | _TBD_ |
| `POST /shorten` | _TBD_ | _TBD_ | _TBD_ |

## Running locally

```bash
cp .env.example .env
docker compose up --build
```

Boots: `postgres`, `redis`, 2× `api` instances, `analytics-worker`, Nginx LB on `:8080`.

```bash
# Shorten
curl -s -X POST http://localhost:8080/shorten \
  -H 'content-type: application/json' \
  -d '{"url":"https://example.com/very/long/path"}'

# Resolve
curl -sI http://localhost:8080/aB3xQ7
```

## Screenshots

- `docs/screenshots/dashboard.png` — analytics dashboard placeholder

## Implementation checklist

- [x] Scaffold + docker-compose (Postgres + Redis + 2 API + worker)
- [x] Express + TS server, `/health`
- [ ] Postgres schema + migrations
- [ ] Distributed ID generator (range allocation)
- [ ] Base62 encoder
- [ ] `POST /shorten` with validation + custom slug support
- [ ] `GET /:slug` with cache lookup + Postgres fallback
- [ ] Click event publisher (Redis stream)
- [ ] Analytics consumer worker
- [ ] Per-IP rate limit on writes
- [ ] Stats endpoint

## License

MIT — see [`LICENSE`](./LICENSE).
