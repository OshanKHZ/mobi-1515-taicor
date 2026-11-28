"""Materialize the next arrivals at a stop for the replay instant (Consulta do passageiro).

    python -m engine.arrivals   # writes cases/arrivals-3053O00008C0.json
"""
import json
from datetime import datetime, timezone

from engine.detect_headway import CASES
from engine.predict import DAYS, Profiles, epoch, predict, segment_medians, stop_points, vehicle_state
from engine.replay import ReplayClock, as_of, gtfs, load_gps
from engine.simulate import local

HORIZON_S = 30 * 60


def materialize(line: str, shape: str, stop: str, gps_path: str, at: str) -> dict:
    clock = ReplayClock.at(at)
    ts = clock.ts
    evidence = as_of(load_gps(gps_path), clock)
    made = datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    stop_along = next(p[3] for p in stop_points(shape) if p[1] == stop)

    def heading_to_stop(rows) -> bool:
        state = vehicle_state(sorted(rows), ts)
        return bool(state) and state[0] == shape and state[1][-1][1] < stop_along

    # Only buses still before the stop on this direction; others would hit the straight-line fallback.
    vehicles = sorted(v for v, rows in evidence.available.items() if heading_to_stop(rows))
    requests = [{"feita_em": made, "id_veiculo": v, "stop_id": stop} for v in vehicles]
    etas, _ = predict(evidence.available, requests, Profiles(segment_medians(DAYS)))
    arrivals = []
    for vehicle, eta in zip(vehicles, etas):
        if eta and epoch(eta) - ts <= HORIZON_S:
            fix = max(evidence.available[vehicle])[0]
            arrivals.append({"vehicle_id": vehicle, "line": line, "eta": local(epoch(eta)), "gps_updated_at": local(fix)})
    arrivals.sort(key=lambda a: a["eta"])
    latest = max(r[0] for rows in evidence.available.values() for r in rows)
    return {
        "stop_id": stop,
        "stop_name": gtfs()[0][stop][0],
        "line": line,
        "direction": gtfs()[3][shape][3],
        "as_of": clock.now.isoformat(),
        "gps_updated_at": local(latest),
        "arrivals": arrivals,
    }


def main() -> None:
    data = materialize("371", "n2a4", "3053O00008C0", "caso-adicional/gps.jsonl.gz", "2026-01-03T10:56:00-03:00")
    path = CASES / f"arrivals-{data['stop_id']}.json"
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(path, len(data["arrivals"]), "arrivals")


if __name__ == "__main__":
    main()
