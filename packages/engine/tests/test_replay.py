from datetime import datetime, timezone

import pytest

from engine.data import DATA
from engine.replay import ReplayClock, as_of, load_gps

T = ReplayClock.at("2026-01-03T10:56:00-03:00")
ts = T.ts


def row(recorded: float, received: float) -> tuple:
    return (recorded, -22.9, -43.3, "n2a4", "371", "onibus", received)


def test_gps_after_t_never_leaks():
    gps = {
        "A": [row(ts - 120, ts - 120), row(ts - 30, ts - 60), row(ts + 10, ts)],
        "B": [row(ts - 5, ts)],  # recorded before T, received in T's minute: late
        "C": [row(ts, ts - 60)],  # recorded exactly at T: not before T
    }
    sliced = as_of(gps, T)
    assert sliced.available == {"A": gps["A"][:2]}
    assert sliced.later == {"A": gps["A"][2:], "B": gps["B"], "C": gps["C"]}
    assert all(r[0] < ts and r[6] < ts for rows in sliced.available.values() for r in rows)


def test_clock_requires_timezone():
    with pytest.raises(ValueError):
        ReplayClock.at("2026-01-03T10:56:00")
    assert T.now.astimezone(timezone.utc) == datetime(2026, 1, 3, 13, 56, tzinfo=timezone.utc)


@pytest.mark.skipif(not (DATA / "caso-adicional/gps.jsonl.gz").exists(), reason="run scripts/fetch_data.py")
def test_malafaia_slice_at_10h56():
    sliced = as_of(load_gps("caso-adicional/gps.jsonl.gz"), T)
    available = [r for rows in sliced.available.values() for r in rows]
    later = [r for rows in sliced.later.values() for r in rows]
    assert available and later
    assert max(r[0] for r in available) < ts and max(r[6] for r in available) < ts
    assert min(max(r[0], r[6]) for r in later) >= ts
