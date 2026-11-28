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


@unittest.skipUnless(os.getenv("TEST_DATABASE_URL"), "requires a disposable PostgreSQL schema")
class ReviewVersionTests(unittest.TestCase):
    def test_reinvestigation_invalidates_the_displayed_version(self):
        dsn = os.environ["TEST_DATABASE_URL"]
        schema = f"review_test_{uuid4().hex}"
        with psycopg.connect(dsn, autocommit=True) as db:
            db.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
            self.addCleanup(self.drop_schema, dsn, schema)
        isolated = make_conninfo(dsn, options=f"-csearch_path={schema}")
        with patch.dict(os.environ, {"DATABASE_URL": isolated}):
            init = Path(__file__).parent / "storage/init_db.py"
            run([sys.executable, str(init), "--seed-dev"], check=True)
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
                review_alert("371-malafaia", Review(decision="approved", proposal_version=old))
            self.assertEqual(conflict.exception.status_code, 409)
            self.assertEqual(stop_notices("3053O00008C0"), [])
            review_alert("371-malafaia", Review(decision="approved", message="Edited", proposal_version=current))
            self.assertEqual(stop_notices("3053O00008C0")[0]["message"], "Edited")

    @staticmethod
    def drop_schema(dsn, schema):
        with psycopg.connect(dsn, autocommit=True) as db:
            db.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))
