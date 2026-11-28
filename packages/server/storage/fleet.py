from psycopg.types.json import Jsonb

from storage.connection import connect


def claim(line, minute, owner):
    with connect() as db:
        row = db.execute("""
            INSERT INTO fleet_cache (line, requested_minute, lease_id, retry_at)
            VALUES (%s, %s, %s, now() + interval '10 seconds')
            ON CONFLICT (line) DO UPDATE SET requested_minute = excluded.requested_minute,
                lease_id = excluded.lease_id, retry_at = excluded.retry_at
            WHERE fleet_cache.requested_minute <= excluded.requested_minute
              AND (fleet_cache.retry_at <= now() OR
                   (fleet_cache.lease_id IS NULL AND fleet_cache.requested_minute < excluded.requested_minute))
            RETURNING snapshot
        """, (line, minute, owner)).fetchone()
        if row is not None:
            return True, row["snapshot"], False
        row = db.execute("SELECT snapshot, lease_id IS NOT NULL AS updating FROM fleet_cache WHERE line = %s",
                         (line,)).fetchone()
        return False, row["snapshot"], row["updating"]


def finish(line, owner, snapshot):
    with connect() as db:
        db.execute("""
            UPDATE fleet_cache SET lease_id = NULL,
                retry_at = CASE WHEN %s THEN 'infinity'::timestamptz ELSE now() + interval '5 seconds' END,
                snapshot = COALESCE(%s, snapshot),
                last_complete = CASE WHEN %s THEN %s ELSE last_complete END
            WHERE line = %s AND lease_id = %s
        """, (snapshot is not None, Jsonb(snapshot) if snapshot is not None else None,
              snapshot is not None and not snapshot["partial"], Jsonb(snapshot), line, owner))


def acquire_slot():
    with connect() as db:
        row = db.execute("""
            SELECT extract(epoch FROM next_at - clock_timestamp()) AS wait,
                   paused_until > clock_timestamp() AS paused
            FROM fleet_quota WHERE source = 'smtr' FOR UPDATE
        """).fetchone()
        if row["paused"]:
            return None
        if row["wait"] > 0:
            return float(row["wait"])
        db.execute("UPDATE fleet_quota SET next_at = clock_timestamp() + interval '334 milliseconds' WHERE source = 'smtr'")
        return 0


def pause(seconds):
    with connect() as db:
        db.execute("""
            UPDATE fleet_quota SET paused_until = greatest(paused_until, clock_timestamp() + %s * interval '1 second')
            WHERE source = 'smtr'
        """, (seconds,))
