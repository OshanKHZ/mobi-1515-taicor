import os
import sys
import unittest
from pathlib import Path
from subprocess import run
from unittest.mock import patch
from uuid import uuid4

import psycopg
from fastapi import HTTPException
from psycopg import sql
from psycopg.conninfo import make_conninfo

from alerts.routes import Review, investigate_alert, review_alert
from notices.routes import stop_notices


@unittest.skipUnless(os.getenv("TEST_DATABASE_URL"), "requires a disposable PostgreSQL database")
class ReviewVersionTests(unittest.TestCase):
    def test_reinvestigation_invalidates_the_displayed_version(self):
        dsn = os.environ["TEST_DATABASE_URL"]
        database = f"review_test_{uuid4().hex}"
        with psycopg.connect(dsn, autocommit=True) as db:
            db.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(database)))
            self.addCleanup(self.drop_database, dsn, database)
        isolated = make_conninfo(dsn, dbname=database)
        with patch.dict(os.environ, {"DATABASE_URL": isolated}):
            init = Path(__file__).parent / "storage/init_db.py"
            run([sys.executable, str(init), "--seed-dev"], check=True)
            from access.permissions import require
            with psycopg.connect(isolated) as db:
                db.execute("INSERT INTO access.subject_roles VALUES ('analyst-1', 'analyst'), ('reviewer-1', 'reviewer')")
            self.assertEqual(require("alerts.investigate")("analyst-1"), "analyst-1")
            with self.assertRaises(HTTPException) as denied:
                require("alerts.review")("analyst-1")
            self.assertEqual(denied.exception.status_code, 403)
            self.assertEqual(require("alerts.review")("reviewer-1"), "reviewer-1")
            def selector(*_):
                names = iter(["inspect_stop_passages", "inspect_route_gps", "propose_notice"])
                def choose(messages):
                    name = next(names)
                    return {"id": name, "type": "function", "function": {"name": name, "arguments": "{}"}}
                return choose

            with patch("alerts.routes.make_selector", selector):
                old = investigate_alert("371-malafaia")["proposal_version"]
                current = investigate_alert("371-malafaia")["proposal_version"]
            self.assertGreater(current, old)
            with self.assertRaises(HTTPException) as conflict:
                review_alert("371-malafaia", Review(decision="approved", proposal_version=old), "reviewer-1")
            self.assertEqual(conflict.exception.status_code, 409)
            self.assertEqual(stop_notices("3053O00008C0"), [])
            review_alert("371-malafaia", Review(decision="approved", message="Edited", proposal_version=current), "reviewer-1")
            with psycopg.connect(isolated) as db:
                self.assertEqual(db.execute("SELECT actor FROM alert_events WHERE event = 'review.approved'").fetchone()[0], "reviewer-1")
            self.assertEqual(stop_notices("3053O00008C0")[0]["message"], "Edited")

    @staticmethod
    def drop_database(dsn, database):
        with psycopg.connect(dsn, autocommit=True) as db:
            db.execute(sql.SQL("DROP DATABASE {}").format(sql.Identifier(database)))
