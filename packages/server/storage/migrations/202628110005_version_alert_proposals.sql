ALTER TABLE alerts ADD COLUMN proposal_version bigint NOT NULL DEFAULT 1 CHECK (proposal_version > 0);
