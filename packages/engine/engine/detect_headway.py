"""Headway gap detector: time since the last passage vs the recent median at a stop.

    python -m engine.detect_headway   # writes cases/caso-371-malafaia.json

Ported from PR #18 onto `engine.replay`: only GPS available at the replay instant
is used, so a passage is counted only once both GPS fixes around it had reached
the central.
"""
import json
from datetime import datetime, timezone
from pathlib import Path
from statistics import median

from engine.data import reference
from engine.predict import stop_points
from engine.replay import ReplayClock, as_of, gtfs, load_gps, passages

CASES = Path(__file__).resolve().parents[1] / "cases"
GAP_FACTOR = 2  # flag when the gap is at least twice the median headway
FRESH_FIX_S = 120


def local(ts: float, clock: ReplayClock) -> str:
    return datetime.fromtimestamp(round(ts), timezone.utc).astimezone(clock.now.tzinfo).isoformat()


def upstream_vehicle(available, shape: str, stop_along: float, ts: float, clock: ReplayClock):
    """Nearest vehicle on the shape still before the stop, with the age of its last fix."""
    ref = reference()
    shapes = gtfs()[2]
    best = None
    for vehicle, rows in available.items():
        last = max(rows)
        if last[3] != shape:
            continue
        x, y = ref["xy"](last[1], last[2])
        along, off = ref["projeta"](float(x), float(y), shapes[shape])
        if off > 60 or along >= stop_along:
            continue
        if best is None or stop_along - along < best["distance_to_stop_m"]:
            best = {
                "vehicle_id": vehicle,
                "lat": last[1],
                "lon": last[2],
                "fix_at": local(last[0], clock),
                "fix_age_seconds": round(ts - last[0]),
                "distance_to_stop_m": round(stop_along - along),
            }
    return best


def detect(line: str, shape: str, stop: str, gps_path: str, at: str, case_id: str):
    clock = ReplayClock.at(at)
    ts = clock.ts
    evidence = as_of(load_gps(gps_path), clock)
    stops, _, _, info = gtfs()
    times = sorted(round(p[9]) for p in passages(evidence.available, {shape}) if p[2] == line and p[7] == stop)
    if len(times) < 3:
        return None
    headways = [b - a for a, b in zip(times, times[1:])]
    typical = median(headways)
    gap = round(ts) - times[-1]
    if typical <= 0 or gap < GAP_FACTOR * typical:
        return None
    stop_along = next(p[3] for p in stop_points(shape) if p[1] == stop)
    nearest = upstream_vehicle(evidence.available, shape, stop_along, ts, clock)
    if nearest is None:
        quality = "no_vehicle_upstream"
    elif nearest["fix_age_seconds"] > FRESH_FIX_S:
        quality = "possible_gps_gap"  # a bus may be closer than its last fix says
    else:
        quality = "ok"
    return {
        "id": case_id,
        "kind": "headway_gap",
        "line": line,
        "shape_id": shape,
        "direction": info[shape][3],
        "stop_id": stop,
        "stop_name": stops[stop][0],
        "as_of": clock.now.isoformat(),
        "gap_seconds": gap,
        "median_seconds": round(typical),
        "ratio": round(gap / typical, 2),
        "passages": [local(t, clock) for t in times],
        "last_passage_at": local(times[-1], clock),
        "nearest_upstream_vehicle": nearest,
        "signal_quality": quality,
        "source": gps_path,
        "note": "Passagens são cruzamentos de veículos reconstruídos do GPS disponível no replay; não medem embarques.",
    }


def main() -> None:
    case = detect("371", "n2a4", "3053O00008C0", "caso-adicional/gps.jsonl.gz", "2026-01-03T10:56:00-03:00", "371-malafaia")
    CASES.mkdir(exist_ok=True)
    path = CASES / "caso-371-malafaia.json"
    path.write_text(json.dumps(case, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(path, json.dumps({k: case[k] for k in ("gap_seconds", "median_seconds", "signal_quality")} if case else None))


if __name__ == "__main__":
    main()
