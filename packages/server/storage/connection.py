import os

import psycopg
from psycopg.rows import dict_row
from contextlib import contextmanager



@contextmanager
def connect():
    with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row, connect_timeout=5) as db:
        yield db
