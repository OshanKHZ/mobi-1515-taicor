CREATE SCHEMA IF NOT EXISTS access;
CREATE TABLE access.role_permissions (
    role text NOT NULL,
    permission text NOT NULL,
    PRIMARY KEY (role, permission)
);
CREATE TABLE access.subject_roles (
    subject text NOT NULL,
    role text NOT NULL CHECK (role IN ('analyst', 'reviewer')),
    PRIMARY KEY (subject, role)
);
INSERT INTO access.role_permissions VALUES
    ('analyst', 'alerts.read'), ('analyst', 'alerts.investigate'),
    ('reviewer', 'alerts.read'), ('reviewer', 'alerts.investigate'), ('reviewer', 'alerts.review');

ALTER TABLE alerts ADD COLUMN reviewed_by text;
CREATE OR REPLACE FUNCTION record_alert_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    kind text;
BEGIN
    IF TG_OP = 'INSERT' THEN
        kind := 'alert.created';
    ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
        kind := 'review.' || NEW.status;
    ELSIF NEW.evidence IS DISTINCT FROM OLD.evidence THEN
        kind := 'evidence.updated';
    ELSIF NEW.investigation IS DISTINCT FROM OLD.investigation THEN
        kind := 'investigation.completed';
    ELSE
        RETURN NEW;
    END IF;
    INSERT INTO alert_events (alert_id, event, actor, request_id, snapshot)
    VALUES (NEW.id, kind,
            CASE WHEN kind LIKE 'review.%' THEN NEW.reviewed_by
                 WHEN kind = 'investigation.completed' THEN 'agent:triage'
                 ELSE 'ingestion' END,
            nullif(current_setting('mobility.request_id', true), '')::uuid, to_jsonb(NEW));
    RETURN NEW;
END;
$$;
