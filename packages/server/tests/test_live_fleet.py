import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Event, Thread
from time import monotonic, sleep

import httpx
import psycopg
import pytest

URL = os.getenv("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="requires disposable migrated Postgres")


@pytest.fixture
def services():
    requests = []
    responses = []
    release = Event()
    started = Event()
    release.set()

    class Source(BaseHTTPRequestHandler):
        def do_GET(self):
            requests.append(monotonic())
            started.set()
            release.wait(6)
            status, headers, payload = responses.pop(0)
            self.send_response(status)
            for key, value in headers.items():
                self.send_header(key, value)
            self.end_headers()
            try:
                self.wfile.write(json.dumps(payload).encode())
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass  # The deadline test disconnects before the source replies.

        def log_message(self, *_):
            pass

    with psycopg.connect(URL) as db:
        db.execute("TRUNCATE fleet_cache")
        db.execute("UPDATE fleet_quota SET next_at = 'epoch', paused_until = 'epoch'")
    with ExitStack() as stack:
        source = stack.enter_context(ThreadingHTTPServer(("127.0.0.1", 0), Source))
        Thread(target=source.serve_forever, daemon=True).start()
        stack.callback(source.shutdown)
        urls = []
        script = """
import socket, sys, uvicorn
from datetime import datetime, timezone
import live_fleet
from fastapi import FastAPI
class FixedClock(datetime):
    @classmethod
    def now(cls, tz=None):
        return datetime(2026, 11, 28, 20, 12, 30, tzinfo=timezone.utc)
live_fleet.datetime = FixedClock
live_fleet.SOURCE = sys.argv[1]
app = FastAPI()
app.include_router(live_fleet.router)
sock = socket.socket()
sock.bind(('127.0.0.1', 0))
print(sock.getsockname()[1], flush=True)
uvicorn.Server(uvicorn.Config(app, log_level='error')).run(sockets=[sock])
"""
        for _ in range(2):
            proc = subprocess.Popen(
                [sys.executable, "-c", script, f"http://127.0.0.1:{source.server_port}"],
                cwd=Path(__file__).resolve().parents[1], env={**os.environ, "DATABASE_URL": URL},
                stdout=subprocess.PIPE, text=True,
            )
            stack.callback(proc.wait, 5)
            stack.callback(proc.terminate)
            base = "http://127.0.0.1:" + proc.stdout.readline().strip()
            for _ in range(100):
                try:
                    if httpx.get(base + "/openapi.json", timeout=1).is_success:
                        break
                except httpx.ConnectError:
                    sleep(0.05)
            urls.append(base + "/api/fleet/lines/")
        yield urls, requests, responses, started, release


def page(cursor=None):
    return 200, {}, {"data": [{"servico": "371", "datetime": "2026-11-28T20:11:55Z"}],
                     "providers_status": {"gps": "ok"}, "next_cursor": cursor}


def test_concurrent_read_and_shared_pause(services):
    urls, calls, replies, started, release = services
    replies.append(page())
    release.clear()
    with httpx.Client(timeout=8) as client, ThreadPoolExecutor(10) as pool:
        first = pool.submit(client.get, urls[0] + "371/positions")
        try:
            assert started.wait(4)
            others = [pool.submit(client.get, urls[i % 2] + "371/positions") for i in range(9)]
            assert all(f.result().json()["state"] == "updating" for f in others)
        finally:
            release.set()
        assert first.result().json()["freshness"] == "recent"
        assert client.get(urls[1] + "371/positions").json()["from_cache"]
        assert len(calls) == 1
        replies.append((429, {"Retry-After": "15"}, {}))
        assert client.get(urls[0] + "809/positions").status_code == 503
        assert client.get(urls[1] + "898/positions").status_code == 503
        assert len(calls) == 2
        with psycopg.connect(URL) as db:
            assert db.execute("SELECT paused_until > now() + interval '12 seconds' FROM fleet_quota").fetchone()[0]


def test_partial_page_preserves_complete_snapshot(services):
    urls, calls, replies, _, _ = services
    replies.append(page())
    with httpx.Client(timeout=8) as client:
        assert not client.get(urls[0] + "371/positions").json()["partial"]
        with psycopg.connect(URL) as db:
            db.execute("UPDATE fleet_cache SET requested_minute = requested_minute - interval '1 minute'")
        replies.extend([page("next")] + [(503, {}, {})] * 3)
        partial = client.get(urls[1] + "371/positions").json()
        assert partial["partial"] and len(partial["observations"]) == 1
        with psycopg.connect(URL) as db:
            assert db.execute("SELECT last_complete->>'partial' FROM fleet_cache").fetchone() == ("false",)
        assert len(calls) == 5
        assert all(b - a >= 0.30 for a, b in zip(calls, calls[1:]))


def test_timeout_returns_prior_minute(services):
    urls, calls, replies, _, release = services
    replies.extend([page(), page()])
    with httpx.Client(timeout=8) as client:
        assert client.get(urls[0] + "371/positions").status_code == 200
        with psycopg.connect(URL) as db:
            db.execute("""UPDATE fleet_cache SET requested_minute = requested_minute - interval '1 minute',
                       snapshot = jsonb_set(snapshot, '{received_minute_utc}', '"2026-11-28T20:10:00Z"')""")
        release.clear()
        try:
            start = monotonic()
            result = client.get(urls[1] + "371/positions").json()
            assert monotonic() - start < 6
            assert result["from_cache"] and result["state"] == "source_unavailable"
            assert result["requested_minute_utc"] != result["received_minute_utc"]
        finally:
            release.set()
        assert len(calls) == 2

        replies.append(page())
        release.clear()
        try:
            response = client.get(urls[0] + "809/positions")
            assert response.status_code == 503
            assert len(calls) == 3
        finally:
            release.set()
