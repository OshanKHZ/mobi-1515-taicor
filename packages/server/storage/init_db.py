import argparse
import os
from datetime import datetime
from getpass import getpass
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
target = parser.add_mutually_exclusive_group()
target.add_argument("--reset-local", action="store_true")
target.add_argument("--prompt-dsn", action="store_true")
parser.add_argument("--seed-dev", action="store_true")
args = parser.parse_args()
if args.reset_local:
    database = psycopg.conninfo.make_conninfo(
        host="127.0.0.1", hostaddr="127.0.0.1", port=55432, dbname="mobility",
        user="mobility", password=os.environ["POSTGRES_PASSWORD"],
    )
elif args.prompt_dsn:
    database = getpass("Postgres connection string: ").strip()
    if not database:
        parser.error("A Postgres connection string is required")
else:
    database = os.environ["DATABASE_URL"]

migrations = sorted((storage / "migrations").glob("*.sql"), key=migration_order)
versions = [path.name.split("_", 1)[0] for path in migrations]
if len(versions) != len(set(versions)):
    raise ValueError("Migration versions must be unique")

with psycopg.connect(database) as connection:
    # Serialize concurrent runs before checking which migrations are pending.
    connection.execute("SELECT pg_advisory_xact_lock(15650001)")
    if args.reset_local:
        connection.execute("DROP TABLE IF EXISTS access.subject_roles, access.role_permissions")
        connection.execute("DROP TABLE IF EXISTS public.alert_events, public.alerts, public.schema_migrations")
        connection.execute("DROP FUNCTION IF EXISTS public.record_alert_event()")
    connection.execute("CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY)")
    applied = {row[0] for row in connection.execute("SELECT version FROM schema_migrations")}
    for path in migrations:
        version = path.name.split("_", 1)[0]
        if version not in applied:
            connection.execute(path.read_text(encoding="utf-8"))
            connection.execute("INSERT INTO schema_migrations VALUES (%s)", (version,))

    if args.seed_dev:
        connection.execute((storage / "seeds/development.sql").read_text(encoding="utf-8"))
