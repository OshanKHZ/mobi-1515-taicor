"""Arrival prediction: historical time per segment + vehicle position from causal GPS.

    python -m engine.predict --caso adicional|principal        # writes out/previsoes-caso-*.csv
    python -m engine.predict --caso exemplo                     # scores the five examples

For each shape we build a time profile along its stops from the median travel time
of each stop-to-stop segment in the history. A request is answered from the last GPS
position available at `feita_em` (recorded and received before it): the remaining
profile time from that position to the stop. Scaling by the vehicle's recent pace was
tried and dropped: it lowered the example score from 78.1% to 76.4%.
"""
import argparse
import bisect
import collections
import csv
import gzip
import math
import runpy
import statistics
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from engine.data import DATA, ROOT, reference
from engine.replay import gtfs, is_available, load_gps

DAYS = ("07", "14", "21")
EXAMPLES = ("483", "557", "629", "863", "867")
CASES = {
    "adicional": (["caso-adicional/gps.jsonl.gz"], "caso-adicional/pedidos-de-previsao.csv"),
    "principal": (
        ["caso-principal/gps-sabado-a.jsonl.xz", "caso-principal/gps-sabado-b.jsonl.xz"],
        "caso-principal/pedidos-de-previsao.csv",
    ),
}
COLUMNS = ["feita_em", "id_veiculo", "stop_id", "chegada_prevista"]
MIN_SAMPLES = 3
MAX_SEGMENT_S = 900
STALE_S = 300  # last fix older than this: no position, fall back


def epoch(iso: str) -> float:
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp()


def iso(ts: float) -> str:
    return datetime.fromtimestamp(round(ts), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


_points: dict[str, list] = {}


def stop_points(shape: str) -> list:
    """(stop_sequence, stop_id, name, distance along shape) in travel order."""
    if shape not in _points:
        stops, seq, shapes, _ = gtfs()
        ok = shape in shapes and shape in seq
        _points[shape] = reference()["pontos_no_shape"](seq[shape], stops, shapes[shape]) if ok else []
    return _points[shape]


def segment_medians(days) -> dict[tuple[str, int], float]:
    """Median seconds from stop i to stop i+1 on each shape, from observed passages."""
    runs = collections.defaultdict(list)
    for day in days:
        with gzip.open(DATA / f"historico/chegadas-observadas-2026-11-{day}.csv.gz", "rt", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                runs[(day, r["id_veiculo"], r["shape_id"])].append((epoch(r["chegada_observada"]), int(r["stop_sequence"])))
    samples = collections.defaultdict(list)
    for (_, _, shape), rows in runs.items():
        index = {p[0]: i for i, p in enumerate(stop_points(shape))}
        rows.sort()
        for (ta, na), (tb, nb) in zip(rows, rows[1:]):
            ia, ib = index.get(na), index.get(nb)
            if ia is not None and ib == ia + 1 and 0 < tb - ta <= MAX_SEGMENT_S:
                samples[(shape, ia)].append(tb - ta)
    return {k: statistics.median(v) for k, v in samples.items() if len(v) >= MIN_SAMPLES}


class Profiles:
    def __init__(self, medians: dict[tuple[str, int], float]):
        self.medians = medians
        speeds = []
        for (shape, i), secs in medians.items():
            pts = stop_points(shape)
            speeds.append((pts[i + 1][3] - pts[i][3]) / secs)
        self.speed = statistics.median(speeds) if speeds else 5.0  # m/s fallback for unseen segments
        self._cache: dict[str, tuple[np.ndarray, np.ndarray]] = {}

    def of(self, shape: str) -> tuple[np.ndarray, np.ndarray]:
        """(distance, cumulative seconds) at each stop of the shape."""
        if shape not in self._cache:
            pts = stop_points(shape)
            dist = np.array([p[3] for p in pts], float)
            secs = [self.medians.get((shape, i), (dist[i + 1] - dist[i]) / self.speed) for i in range(len(pts) - 1)]
            self._cache[shape] = dist, np.concatenate([[0.0], np.cumsum(secs)])
        return self._cache[shape]


def vehicle_state(rows: list[tuple], ts: float):
    """Shape, along-shape track [(t, distance)] of the last run available at ts, or None."""
    ref = reference()
    _, _, shapes, _ = gtfs()
    seen = [r for r in rows if is_available(r, ts)]
    if not seen or ts - seen[-1][0] > STALE_S:
        return None
    shape = seen[-1][3]
    if not stop_points(shape):
        return None
    start = len(seen)
    while start > 0 and seen[start - 1][3] == shape:
        start -= 1
    run = seen[start:][-40:]
    xs, ys = ref["xy"]([r[1] for r in run], [r[2] for r in run])
    track, prev, off = [], None, 999.0
    for k, r in enumerate(run):
        d, off = ref["projeta"](float(xs[k]), float(ys[k]), shapes[shape], prev)
        if off <= 60:
            prev = d
            track.append((r[0], d))
    if not track or off > 60:
        return None
    return shape, track


def haversine(a, b, c, d) -> float:
    p1, p2 = math.radians(a), math.radians(c)
    x = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(d - b) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(x))


def predict(gps, requests, profiles: Profiles) -> tuple[list[str], collections.Counter]:
    stops = gtfs()[0]
    states, out, stats = {}, [], collections.Counter()
    for req in requests:
        ts, vehicle, stop = epoch(req["feita_em"]), req["id_veiculo"], req["stop_id"]
        key = (vehicle, ts)
        if key not in states:
            rows = sorted(gps.get(vehicle, []))
            states[key] = (vehicle_state(rows, ts), rows)
        state, rows = states[key]
        eta = None
        if state:
            shape, track = state
            dist, secs = profiles.of(shape)
            t_last, along = track[-1]
            ahead = [i for i, p in enumerate(stop_points(shape)) if p[1] == stop and p[3] > along - 30]
            if ahead:
                remaining = secs[ahead[0]] - np.interp(along, dist, secs)
                eta = t_last + max(remaining, 0)
                stats["profile"] += 1
        if eta is None:
            # Not on the current shape ahead (e.g. next trip): straight line at a slow bus speed.
            seen = [r for r in rows if is_available(r, ts)]
            if seen and stop in stops and ts - seen[-1][0] <= 900:
                _, lat, lon = stops[stop]
                eta = seen[-1][0] + 1.3 * haversine(seen[-1][1], seen[-1][2], lat, lon) / profiles.speed
                stats["fallback"] += 1
            else:
                stats["blank"] += 1
        out.append(iso(max(eta, ts)) if eta is not None else "")
    return out, stats


def read_requests(path: Path) -> list[dict]:
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def write(path: Path, requests, predictions) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(COLUMNS)
        for req, eta in zip(requests, predictions):
            w.writerow([req["feita_em"], req["id_veiculo"], req["stop_id"], eta])
    check_schema(path)


def check_schema(path: Path) -> None:
    with open(DATA / "referencias/modelo-previsoes.csv", encoding="utf-8-sig") as f:
        expected = next(csv.reader(f))
    with open(path, encoding="utf-8") as f:
        header = next(csv.reader(f))
    if header != expected:
        raise ValueError(f"{path.name}: header {header} != {expected}")


def load_all_gps(paths) -> dict[str, list[tuple]]:
    gps: dict[str, list[tuple]] = {}
    for p in paths:
        for vehicle, rows in load_gps(p).items():
            gps.setdefault(vehicle, []).extend(rows)
    return gps


def score(predictions_path: Path, requests_path: Path, arrivals_path: Path) -> dict:
    ev = runpy.run_path(str(DATA / "scripts/avaliar_previsao.py"))
    results, _, _ = ev["avalia"](str(predictions_path), ev["carrega_chegadas"](str(arrivals_path)), str(requests_path))
    return ev["resumo"](results)


def run_examples(out: Path) -> None:
    # The examples are from 21/11, so learn only from the other two Saturdays.
    profiles = Profiles(segment_medians(("07", "14")))
    hits = total = 0
    for line in EXAMPLES:
        base = DATA / f"exemplos/linha-{line}"
        requests = read_requests(base / "pedidos-de-previsao.csv")
        predictions, stats = predict(load_all_gps([base / "gps.jsonl.gz"]), requests, profiles)
        path = out / f"previsoes-exemplo-{line}.csv"
        write(path, requests, predictions)
        r = score(path, base / "pedidos-de-previsao.csv", base / "chegadas-observadas.csv")
        hits, total = hits + r["acertos"], total + r["n"]
        print(f"linha {line}: {r['nota']:.1f}% ({r['acertos']}/{r['n']}) {dict(stats)}")
    print(f"exemplos: {100 * hits / total:.1f}% ({hits}/{total})")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--caso", choices=[*CASES, "exemplo"], required=True)
    ap.add_argument("--saida", type=Path, default=ROOT / "out")
    a = ap.parse_args()
    if a.caso == "exemplo":
        return run_examples(a.saida)
    gps_paths, requests_path = CASES[a.caso]
    requests = read_requests(DATA / requests_path)
    predictions, stats = predict(load_all_gps(gps_paths), requests, Profiles(segment_medians(DAYS)))
    path = a.saida / f"previsoes-caso-{a.caso}.csv"
    write(path, requests, predictions)
    print(f"{path}: {len(requests)} pedidos {dict(stats)}")


if __name__ == "__main__":
    main()
