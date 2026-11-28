-- Human decisions, connection-scoped alerts and the trail of evidence consulted.
CREATE TABLE IF NOT EXISTS reviews (
    id bigserial PRIMARY KEY,
    occurrence_id text NOT NULL,
    decision text NOT NULL CHECK (decision IN ('approve', 'adjust', 'reject', 'needs_verification')),
    reviewer_note text,
    proposed_text text,
    final_text text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((decision IN ('approve', 'adjust')) = (final_text IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS reviews_occurrence_idx ON reviews (occurrence_id, created_at);

ALTER TABLE alerts
    ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'stop' CHECK (scope IN ('stop', 'connection')),
    ADD COLUMN IF NOT EXISTS connection_id text,
    ADD COLUMN IF NOT EXISTS review_id bigint REFERENCES reviews (id),
    ADD COLUMN IF NOT EXISTS published_at timestamptz,
    ALTER COLUMN gap_seconds DROP NOT NULL,
    ALTER COLUMN median_seconds DROP NOT NULL;
ALTER TABLE alerts DROP CONSTRAINT IF EXISTS alerts_connection_scope_check;
ALTER TABLE alerts ADD CONSTRAINT alerts_connection_scope_check CHECK ((scope = 'connection') = (connection_id IS NOT NULL));

CREATE TABLE IF NOT EXISTS evidence_trail (
    id bigserial PRIMARY KEY,
    occurrence_id text NOT NULL,
    investigation_id text NOT NULL,
    tool_name text NOT NULL,
    params jsonb NOT NULL DEFAULT '{}',
    summary text NOT NULL,
    consulted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS evidence_trail_occurrence_idx ON evidence_trail (occurrence_id, consulted_at);
