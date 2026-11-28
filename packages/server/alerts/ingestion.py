from datetime import datetime

from psycopg.types.json import Jsonb


def import_signals(db, payload):
    signals = payload if isinstance(payload, list) else [payload] if payload else []
    for signal in signals:
        instant = datetime.fromisoformat(signal["as_of"])
        if instant.utcoffset() is None:
            raise ValueError("as_of requires a timezone offset")
        db.execute(
            """
            INSERT INTO alerts (id, line, direction, stop_id, stop_name, observed_time,
                                gap_seconds, median_seconds, evidence, proposal)
            VALUES (%(id)s, %(line)s, %(direction)s, %(stop_id)s, %(stop_name)s,
                    %(observed_time)s, %(gap_seconds)s, %(median_seconds)s, %(evidence)s, '')
            ON CONFLICT (id) DO UPDATE SET gap_seconds = excluded.gap_seconds,
                median_seconds = excluded.median_seconds, evidence = excluded.evidence,
                investigation = NULL, proposal = '', proposal_version = alerts.proposal_version + 1
            WHERE alerts.status = 'pending' AND alerts.evidence IS DISTINCT FROM excluded.evidence
            """,
            {**signal, "observed_time": instant.time(), "evidence": Jsonb(signal)},
        )
