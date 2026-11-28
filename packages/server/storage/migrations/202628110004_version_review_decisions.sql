ALTER TABLE alerts
    ADD COLUMN proposal_version bigint NOT NULL DEFAULT 1 CHECK (proposal_version > 0),
    ADD COLUMN recommendation text CHECK (recommendation IN ('publish_alert', 'needs_verification', 'no_action'));
ALTER TABLE reviews ADD COLUMN proposal_version bigint, ADD COLUMN request_id uuid;
ALTER TABLE evidence_trail ADD COLUMN request_id uuid;
