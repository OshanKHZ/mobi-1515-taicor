import math
import runpy
from collections import defaultdict
from datetime import datetime, timezone
from uuid import NAMESPACE_URL, uuid5

from packages.engine.headways.detection import measure_headway



def scan(data, scenario):
    instant = datetime.fromisoformat(scenario["as_of"])
    if instant.utcoffset() is None:
        raise ValueError("as_of requires a timezone offset")
    cutoff = instant.timestamp()
    minimum = scenario.get("minimum_passages", 3)
    multiplier = scenario.get("gap_multiplier", 2)
    if type(minimum) is not int or minimum < 3 or not math.isfinite(multiplier) or multiplier <= 1:
        raise ValueError("Expected at least 3 passages and a finite multiplier above 1")

    tools = runpy.run_path(str(data / "scripts/chegadas_observadas.py"))
    stops, sequences, shapes, info = tools["carrega_gtfs"](data / scenario["gtfs"])
    targets = scenario["targets"]
    selected = {target["shape"]: shapes[target["shape"]] for target in targets}
    for target in targets:
        if target["stop_id"] not in {stop for _, stop in sequences[target["shape"]]}:
            raise ValueError(f"Stop outside requested shape: {target}")

    gps = tools["le_gps"](str(data / scenario["gps"]))
    observed = {}
    latest = {}
    for vehicle, rows in gps.items():
        # Keep shape transitions so interpolation never bridges different runs.
        available = [r for r in rows if r[0] < cutoff and r[6] < cutoff]
        if any(r[3] in selected for r in available):
            observed[vehicle] = available
            for timestamp, _, _, shape, line, _, _ in available:
                key = (line, shape)
                latest[key] = max(timestamp, latest.get(key, timestamp))

    crossings, _ = tools["chegadas"](observed, stops, sequences, selected, info)
    groups = defaultdict(list)
    for row in crossings:
        groups[row[2], row[3], row[7]].append(row[9])

    signals = []
    ids = set()
    for target in targets:
        line, shape, stop = target["line"], target["shape"], target["stop_id"]
        key = f"{line}/{shape}/{stop}/{instant.astimezone(timezone.utc).isoformat()}"
        identity = target.get("id", str(uuid5(NAMESPACE_URL, key)))
        if identity in ids:
            raise ValueError("Duplicate signal identity in scenario")
        ids.add(identity)
        metrics = measure_headway(groups[line, shape, stop], cutoff, minimum, multiplier)
        if metrics:
            last_fix = latest.get((line, shape))
            signals.append({
                "id": identity, "line": line, "direction": info[shape][3],
                "stop_id": stop, "stop_name": stops[stop][0], "as_of": instant.isoformat(),
                "shape": shape, "passage_count": len(metrics["passages"]),
                "gps_age_seconds": None if last_fix is None else math.ceil(cutoff - last_fix),
                **metrics,
            })
    return signals
