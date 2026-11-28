ALTER TABLE alerts
    ADD COLUMN closed_at timestamptz,
    ADD COLUMN closed_by text,
    ADD COLUMN closure_reason text,
    ADD COLUMN closure_request_id uuid,
    ADD CONSTRAINT alerts_closure_check CHECK (
        num_nonnulls(closed_at, closed_by, closure_reason, closure_request_id) = 0
        OR (status = 'approved' AND num_nonnulls(closed_at, closed_by, closure_reason, closure_request_id) = 4)
    );
