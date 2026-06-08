-- URL shortener schema. Loaded into Postgres on first boot via docker-compose.

CREATE TABLE IF NOT EXISTS links (
    id BIGSERIAL PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    target_url TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,
    created_by_ip TEXT
);

CREATE INDEX IF NOT EXISTS links_slug_idx ON links (slug) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS links_expires_idx ON links (expires_at) WHERE expires_at IS NOT NULL;

-- ID range allocator. Each API instance reserves a contiguous range, then
-- encodes IDs from that range as Base62 slugs locally without further coordination.
CREATE TABLE IF NOT EXISTS id_ranges (
    instance_id TEXT PRIMARY KEY,
    range_start BIGINT NOT NULL,
    range_end BIGINT NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE SEQUENCE IF NOT EXISTS slug_id_seq START 1000000;

-- Click events. Inserted by the analytics worker consuming the Redis stream.
CREATE TABLE IF NOT EXISTS clicks (
    id BIGSERIAL PRIMARY KEY,
    link_id BIGINT NOT NULL REFERENCES links(id) ON DELETE CASCADE,
    clicked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ip_hash TEXT,
    user_agent TEXT,
    referrer TEXT
);

CREATE INDEX IF NOT EXISTS clicks_link_idx ON clicks (link_id, clicked_at DESC);
