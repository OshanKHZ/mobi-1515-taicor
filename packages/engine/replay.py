import argparse
import json
import runpy
from datetime import datetime
from pathlib import Path
from statistics import median


ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATA = ROOT / ".references/builders-day-rio/mobilidade"
CUTOFF = datetime.fromisoformat("2026-01-03T10:56:00-03:00")
SHAPE = "n2a4"
STOP = "3053O00008C0"


def detect(data: Path):
    reference = runpy.run_path(str(data / "scripts/chegadas_observadas.py"))
    stops, sequences, shapes, info = reference["carrega_gtfs"](data / "referencias/gtfs_schedule.zip")
    gps = reference["le_gps"](str(data / "caso-adicional/gps.jsonl.gz"))
    cutoff = CUTOFF.timestamp()
    # A crossing is knowable only after both GPS samples have reached the central.
    observed = {
        vehicle: [row for row in rows if row[0] < cutoff and row[6] < cutoff]
        for vehicle, rows in gps.items()
    }
    passages, _ = reference["chegadas"](observed, stops, sequences, {SHAPE: shapes[SHAPE]}, info)
    times = sorted(round(row[9]) for row in passages if row[2] == "371" and row[7] == STOP)
    if len(times) < 3:
        return None
    typical = median(b - a for a, b in zip(times, times[1:]))
    gap = int(cutoff) - times[-1]
    if typical <= 0 or gap < 2 * typical:
        return None
    return {
        "id": "371-malafaia", "line": "371", "direction": info[SHAPE][3],
        "stop_id": STOP, "stop_name": stops[STOP][0], "as_of": CUTOFF.isoformat(),
        "gap_seconds": gap, "median_seconds": round(typical),
        "passage_count": len(times),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA)
    args = parser.parse_args()
    print(json.dumps(detect(args.data)))
