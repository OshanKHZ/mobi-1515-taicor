import argparse
import csv
import gzip
import subprocess
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory

from packages.engine.arrivals.estimate import estimate_arrivals


def read_segments(files):
    samples = defaultdict(list)
    for path in files:
        vehicles = defaultdict(list)
        with gzip.open(path, "rt", encoding="utf-8-sig", newline="") as stream:
            for row in csv.DictReader(stream):
                vehicles[row["id_veiculo"]].append((
                    datetime.fromisoformat(row["chegada_observada"]).timestamp(), row["servico"],
                    row["shape_id"], int(row["stop_sequence"]), row["stop_id"],
                ))
        for rows in vehicles.values():
            rows.sort()
            for first, second in zip(rows, rows[1:]):
                duration = second[0] - first[0]
                if first[1:3] == second[1:3] and second[3] == first[3] + 1 and 0 < duration <= 1200:
                    samples[first[1], first[4], second[4]].append(duration)
    return {key: median(values) for key, values in samples.items()}


def generate(data, case, output, segments):
    requests = case / "pedidos-de-previsao.csv"
    with TemporaryDirectory() as temporary:
        baseline = Path(temporary) / "baseline.csv"
        subprocess.run([
            sys.executable, str(data / "scripts/baseline_previsao.py"),
            "--gps", *map(str, sorted(case.glob("gps*.jsonl*"))),
            "--gtfs", str(data / "referencias/gtfs_schedule.zip"),
            "--pedidos", str(requests), "--saida", str(baseline),
        ], check=True)
        with requests.open(encoding="utf-8-sig", newline="") as stream:
            orders = list(csv.DictReader(stream))
        with baseline.open(encoding="utf-8-sig", newline="") as stream:
            predictions = list(csv.DictReader(stream))

    groups = defaultdict(list)
    keys = ("feita_em", "id_veiculo", "stop_id")
    for i, (order, estimate) in enumerate(zip(orders, predictions, strict=True)):
        if any(order[key] != estimate[key] for key in keys):
            raise ValueError("Baseline rows differ from the requested stops")
        groups[order["feita_em"], order["id_veiculo"], order["servico"]].append(i)
    for (_, _, line), indices in groups.items():
        stops = [orders[i]["stop_id"] for i in indices]
        raw = [predictions[i]["chegada_prevista"] for i in indices]
        anchors = [datetime.fromisoformat(value).timestamp() if value else None for value in raw]
        for i, epoch in zip(indices, estimate_arrivals(line, stops, anchors, segments)):
            if epoch is not None:
                predictions[i]["chegada_prevista"] = datetime.fromtimestamp(
                    round(epoch), timezone.utc
                ).strftime("%Y-%m-%dT%H:%M:%SZ")

    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as temporary:
        staged = Path(temporary) / "predictions.csv"
        with staged.open("w", encoding="utf-8", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=(*keys, "chegada_prevista"))
            writer.writeheader()
            writer.writerows(predictions)
        staged.replace(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path, default=Path(".references/builders-day-rio/mobilidade"))
    parser.add_argument("--output", type=Path, default=Path(".local/forecasts"))
    parser.add_argument("--examples", action="store_true")
    args = parser.parse_args()
    history = sorted((args.data / "historico").glob("chegadas-observadas-*.csv.gz"))
    cases = sorted((args.data / "exemplos").glob("linha-*")) if args.examples else [
        args.data / "caso-principal", args.data / "caso-adicional",
    ]
    if args.examples:
        # All labeled examples share a service date. Exclude that day from training.
        with (cases[0] / "pedidos-de-previsao.csv").open(encoding="utf-8-sig") as stream:
            date = next(csv.DictReader(stream))["feita_em"][:10]
        history = [p for p in history if p.name < f"chegadas-observadas-{date}.csv.gz"]
    if not history:
        parser.error("No eligible historical arrivals found")
    segments = read_segments(history)
    for case in cases:
        output = args.output / f"previsoes-{case.name}.csv"
        generate(args.data, case, output, segments)
        print(output, flush=True)
