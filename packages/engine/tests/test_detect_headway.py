import json

import pytest

from engine.data import DATA
from engine.detect_headway import CASES, detect

TOLERANCE_S = 10
pytestmark = pytest.mark.skipif(not (DATA / "caso-adicional/gps.jsonl.gz").exists(), reason="run scripts/fetch_data.py")


def test_malafaia_gap_at_10h56():
    case = detect("371", "n2a4", "3053O00008C0", "caso-adicional/gps.jsonl.gz", "2026-01-03T10:56:00-03:00", "371-malafaia")
    assert (case["line"], case["stop_name"], case["direction"]) == ("371", "Malafaia", "Praça da República")
    assert abs(case["gap_seconds"] - 725) <= TOLERANCE_S  # 12min05s
    assert abs(case["median_seconds"] - 296) <= TOLERANCE_S  # 4min56s
    assert case["signal_quality"] in {"ok", "possible_gps_gap", "no_vehicle_upstream"}
    assert all(p < case["as_of"] for p in case["passages"])
    # The materialized case served by the API must match a fresh run.
    assert json.loads((CASES / "caso-371-malafaia.json").read_text(encoding="utf-8")) == case


def test_no_case_before_the_gap_opens():
    assert detect("371", "n2a4", "3053O00008C0", "caso-adicional/gps.jsonl.gz", "2026-01-03T10:46:00-03:00", "x") is None
