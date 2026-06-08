# Architecture — URL Shortener

## Distributed ID generation

We don't want UUIDs (too long) and we don't want per-request Postgres roundtrips
for ID allocation (latency + bottleneck).

**Approach: range allocation + Base62 encoding.**

1. On startup, each API instance INSERTs into `id_ranges`, claiming
   `[next_start, next_start + ID_RANGE_SIZE)` from `slug_id_seq`.
2. IDs from that range are encoded as Base62 (`0-9a-zA-Z`, 62 chars/symbol) —
   `1_000_000` → `4c92`, `999_999_999` → `15FTGf`.
3. When the local range is exhausted, the instance claims another.
4. On clean shutdown, unused IDs in the current range are abandoned. This is
   fine: 1000 IDs is ~6 chars worth and we have 2^62 / 1000 ranges available.

**Properties:**
- No per-request DB lock for ID generation.
- Globally unique across all instances.
- Slugs are short (4–7 chars for the foreseeable future).
- Not sequentially guessable (instances interleave ranges) without being
  cryptographically random.

If unguessability matters more (e.g. private links), generate a random 7-byte
slug and check Postgres for collision instead.

## Cache strategy

- **Read-through:** API checks Redis `slug:{slug}` → on miss, query Postgres,
  populate cache with TTL = `min(expiresAt - now, 24h)`.
- **Invalidation:** on `DELETE /links/:slug`, soft-delete in PG and `DEL`
  the cache key. Cache TTL bounds inconsistency to 24h worst-case.
- **Negative caching:** unknown slugs cached for 60s with a sentinel to absorb
  scanning attacks.

## Click pipeline

```mermaid
flowchart LR
    API -- XADD --> S[(Redis Stream 'clicks')]
    S -- XREADGROUP --> W[Analytics worker]
    W -- INSERT --> PG[(clicks table)]
```

- API never blocks on click persistence. If Redis is down, the click is dropped
  and a counter is incremented — the redirect still succeeds.
- Worker uses a consumer group so multiple workers share the load.
- PG `clicks` table is partitioned by month for retention rotation (TBD).

## Rate limiting

`POST /shorten` is limited per source IP via a Redis token bucket
(reusing the algorithm pattern from `distributed-rate-limiter`).
Default: 20 writes/minute/IP.

## Why not a NoSQL store?

Postgres is the source of truth for two reasons:
1. The `links` table benefits from constraints (`UNIQUE slug`, FKs from `clicks`).
2. The ID range allocator needs transactional `INSERT ... RETURNING` semantics.

Redis is purely a cache + stream. Either can fail without losing data.
