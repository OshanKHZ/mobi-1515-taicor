CREATE TABLE IF NOT EXISTS alerts (
    id text PRIMARY KEY,
    line text NOT NULL,
    direction text NOT NULL,
    stop_id text NOT NULL,
    stop_name text NOT NULL,
    replay_time time NOT NULL,
    gap_seconds integer NOT NULL CHECK (gap_seconds >= 0),
    median_seconds integer NOT NULL CHECK (median_seconds > 0),
    proposal text NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    message text,
    reviewed_at timestamptz,
    CHECK ((status = 'approved') = (message IS NOT NULL)),
    CHECK ((status = 'pending') = (reviewed_at IS NULL))
);
