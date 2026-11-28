import os

import psycopg
from psycopg.rows import dict_row
from contextlib import contextmanager

from telemetry import request_id


@contextmanager
def connect():
    with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row, connect_timeout=5) as db:
        if identifier := request_id.get():
            db.execute("SELECT set_config('mobility.request_id', %s, true)", (identifier,))
        yield db
