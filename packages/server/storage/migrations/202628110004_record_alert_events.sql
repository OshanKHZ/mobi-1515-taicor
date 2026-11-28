CREATE TABLE alert_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    alert_id text NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    event text NOT NULL,
    actor text NOT NULL,
    request_id uuid,
    snapshot jsonb NOT NULL
);
CREATE INDEX alert_events_alert_id_idx ON alert_events (alert_id, id);

CREATE FUNCTION record_alert_event() RETURNS trigger LANGUAGE plpgsql AS $$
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
            CASE WHEN kind LIKE 'review.%' THEN 'reviewer:shared'
                 WHEN kind = 'investigation.completed' THEN 'agent:triage'
                 ELSE 'ingestion' END,
            nullif(current_setting('mobility.request_id', true), '')::uuid, to_jsonb(NEW));
    RETURN NEW;
END;
$$;
CREATE TRIGGER audit_alert_change AFTER INSERT OR UPDATE ON alerts
FOR EACH ROW EXECUTE FUNCTION record_alert_event();
