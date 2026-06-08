# Benchmarks — URL Shortener

## Methodology

- 2× API instances behind Nginx, 1× Postgres, 1× Redis, 1× analytics worker.
- `autocannon`, 100 connections, 60s per scenario, 10s warmup discarded.
- Two read scenarios: 100% cache-hit (single slug) and 5% cache-hit (10k slug pool).
- One write scenario: `POST /shorten` with unique URLs.

## Results

_To be populated after first run._

| Scenario | RPS | p50 | p95 | p99 |
|---|---|---|---|---|
| `GET /:slug` (cache hit) | _TBD_ | _TBD_ | _TBD_ | _TBD_ |
| `GET /:slug` (5% hit) | _TBD_ | _TBD_ | _TBD_ | _TBD_ |
| `POST /shorten` | _TBD_ | _TBD_ | _TBD_ | _TBD_ |
