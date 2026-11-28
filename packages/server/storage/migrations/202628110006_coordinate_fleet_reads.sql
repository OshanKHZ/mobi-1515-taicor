CREATE TABLE fleet_cache (
    line text PRIMARY KEY,
    requested_minute timestamptz NOT NULL,
    lease_id uuid,
    retry_at timestamptz NOT NULL,
    snapshot jsonb,
    last_complete jsonb
);
CREATE TABLE fleet_quota (
    source text PRIMARY KEY,
    next_at timestamptz NOT NULL,
    paused_until timestamptz NOT NULL
);
INSERT INTO fleet_quota VALUES ('smtr', 'epoch', 'epoch');
