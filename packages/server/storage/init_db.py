import argparse
import os
from datetime import datetime
from pathlib import Path

import psycopg
from dotenv import load_dotenv

storage = Path(__file__).resolve().parent
load_dotenv(storage.parents[2] / ".env")


def migration_order(path: Path):
    version, _ = path.stem.split("_", 1)
    if len(version) != 12 or not version.isdigit():
        raise ValueError(f"Expected YYYYDDMMNNNN_action.sql: {path.name}")
    return datetime.strptime(version[:8], "%Y%d%m"), int(version[8:])


parser = argparse.ArgumentParser()
parser.add_argument("--reset-local", action="store_true")
parser.add_argument("--migrate-only", action="store_true")
args = parser.parse_args()
if args.reset_local:
    database = psycopg.conninfo.make_conninfo(
        host="127.0.0.1", hostaddr="127.0.0.1", port=55432, dbname="mobility",
        user="mobility", password=os.environ["POSTGRES_PASSWORD"],
    )
else:
    database = os.environ["DATABASE_URL"]

with psycopg.connect(database) as connection:
    # Serialize concurrent runs before checking which migrations are pending.
    connection.execute("SELECT pg_advisory_xact_lock(15650001)")
    if args.reset_local:
        connection.execute("DROP TABLE IF EXISTS access.demo_sessions, access.demo_accounts")
        connection.execute("DROP TABLE IF EXISTS fleet_cache, fleet_quota")
        connection.execute("DROP TABLE IF EXISTS access.subject_roles, access.role_permissions")
        connection.execute("DROP TABLE IF EXISTS public.alerts, public.reviews, public.evidence_trail, public.schema_migrations")
    connection.execute("CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY)")
    applied = {row[0] for row in connection.execute("SELECT version FROM schema_migrations")}
    for path in sorted((storage / "migrations").glob("*.sql"), key=migration_order):
        version = path.name.split("_", 1)[0]
        if version not in applied:
            connection.execute(path.read_text(encoding="utf-8"))
            connection.execute("INSERT INTO schema_migrations VALUES (%s)", (version,))
    if not args.migrate_only:
        connection.execute((storage / "seed_replay.sql").read_text(encoding="utf-8"))
