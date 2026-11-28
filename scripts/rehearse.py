"""Rehearsal smoke check: hit the running API and confirm the numbers the demo script shows.

Usage: just rehearse [base_url]   (default http://127.0.0.1:8765; REVIEW_TOKEN read from .env)
Numbers below are the ones in docs/demo-scope.md "Checklist de ensaio".
"""
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
BASE = (sys.argv[1] if len(sys.argv) > 1 else os.environ.get("API_URL", "http://127.0.0.1:8765")).rstrip("/")
TOKEN = os.environ.get("REVIEW_TOKEN", "")
failed = 0


def call(path: str, body: dict | None = None, auth: bool = False):
    headers = {"content-type": "application/json", **({"x-review-token": TOKEN} if auth else {})}
    data = json.dumps(body).encode() if body is not None else None
    with urllib.request.urlopen(urllib.request.Request(BASE + path, data, headers), timeout=90) as res:
        return json.load(res)


def check(step: str, fn):
    global failed
    try:
        detail = fn()
        print(f"✓ {step}" + (f" — {detail}" if detail else ""))
    except (AssertionError, urllib.error.URLError, KeyError, TimeoutError) as exc:
        failed += 1
        print(f"✗ {step} — {exc!r}")


def malafaia():
    c = call("/api/occurrences/371-malafaia")
    assert (c["gap_seconds"], c["median_seconds"]) == (725, 296), (c["gap_seconds"], c["median_seconds"])
    assert c["signal_quality"] in {"ok", "possible_gps_gap", "no_vehicle_upstream"}
    return f"gap 12min05s vs mediana 4min56s, sinal {c['signal_quality']}"


def santa_cruz():
    c = call("/api/occurrences/898-809-santa-cruz")
    assert c["wait_for_next_seconds"] == 1096 and c["alternative"]["saves_seconds"] == 1121, c["alternative"]
    assert "Antônio Gomide" in c["alternative"]["action"]
    return f"{c['alternative']['action']}, economiza 18min41s"


def simulation():
    s = call("/api/simulations/wait", {"occurrence_id": "898-809-santa-cruz", "hold_minutes": 3})
    assert s["gain_seconds_per_transfer"] == 1001 and s["break_even_riders_per_transfer"] == 5.6, s
    return "segurar 3 min: ganho 16min41s, equilíbrio 5,6 pessoas (estimativa)"


def alerts():
    ids = {a["id"]: a["status"] for a in call("/api/alerts", auth=True)}
    assert {"371-malafaia", "898-809-santa-cruz"} <= ids.keys(), ids
    return ", ".join(f"{k}={v}" for k, v in sorted(ids.items()))


def investigation():
    r = call("/api/investigations", {"occurrence_id": "371-malafaia"}, auth=True)
    assert r["occurrence_id"] == "371-malafaia" and r["trail"], r
    return f"modo {r['mode']}" + (f" ({r['fallback_reason']})" if r["fallback_reason"] else "") + f", trilha salva={r['trail_saved']}"


check("API e banco no ar", lambda: call("/api/health")["status"])
check("371 Malafaia", malafaia)
check("898 → 809 Santa Cruz", santa_cruz)
check("Simulação esperar vs sair", simulation)
check("Alertas da seed (token)", alerts)
check("Investigar 371 (sem chave usa fallback)", investigation)
check("Consulta do ponto Malafaia", lambda: f"{len(call('/api/stops/3053O00008C0/notices'))} aviso(s) publicado(s)")
sys.exit(1 if failed else 0)
