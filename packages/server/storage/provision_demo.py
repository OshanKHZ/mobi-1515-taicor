import os
import secrets
import sys
from getpass import getpass
from pathlib import Path

from dotenv import load_dotenv

server = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(server))
from access.demo import password_hash
from storage.connection import connect


def provision(password):
    if not 12 <= len(password) <= 256:
        raise ValueError("Use a password between 12 and 256 characters")
    salt = secrets.token_bytes(16)
    with connect() as db:
        db.execute("INSERT INTO access.demo_accounts (username, password_hash, salt) VALUES ('demo', %s, %s) "
                   "ON CONFLICT (username) DO UPDATE SET password_hash = excluded.password_hash, "
                   "salt = excluded.salt, failures = 0", (password_hash(password, salt), salt))
        db.execute("DELETE FROM access.demo_sessions WHERE username = 'demo'")
        db.execute("INSERT INTO access.subject_roles VALUES ('demo:demo', 'reviewer') ON CONFLICT DO NOTHING")


if __name__ == "__main__":
    load_dotenv(server.parents[1] / ".env")
    provision(os.getenv("DEMO_PASSWORD") or getpass("Password for demo: "))
    print("Demo reviewer is ready.")
