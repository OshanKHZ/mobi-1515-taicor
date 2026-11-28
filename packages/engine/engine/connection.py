"""Connection at risk (898 -> 809 at Santa Cruz) and the wait-vs-leave simulation.

    python -m engine.connection   # writes cases/caso-898-809-santa-cruz.json

Input is the observed passages of 21/11 (vehicle crossings rebuilt by the organizers).
They say when buses passed, not how many people wanted to transfer: the number of
affected passengers is unknown and only appears as a break-even estimate.
"""
import csv
import gzip
import io
import json
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

from engine.data import DATA
from engine.predict import epoch, stop_points
from engine.replay import gtfs

CASES = Path(__file__).resolve().parents[1] / "cases"
RIO = timezone(timedelta(hours=-3))
MISSED_WITHIN_S = 300  # feeder arrived up to 5 min after the connecting bus left
LONG_WAIT_S = 600  # and the next connecting bus is 10+ min away


def local(ts: float) -> str:
    return datetime.fromtimestamp(round(ts), timezone.utc).astimezone(RIO).isoformat()


def load_passages(day: str) -> list[dict]:
    with gzip.open(DATA / f"historico/chegadas-observadas-{day}.csv.gz", "rt", encoding="utf-8") as f:
        return [{**r, "t": epoch(r["chegada_observada"])} for r in csv.DictReader(f)]


def at(rows, line: str, stop: str) -> list[dict]:
    return sorted((r for r in rows if r["servico"] == line and r["stop_id"] == stop), key=lambda r: r["t"])


def serves_after(shape: str, origin: str, destination: str) -> bool:
    """GTFS: does this shape reach `destination` after `origin`?"""
    order = [p[1] for p in stop_points(shape)]
    return origin in order and destination in order[order.index(origin) + 1 :]


def gtfs_headway(line: str, shape: str, when: datetime) -> int | None:
    """Scheduled headway (s) of a Saturday trip on this shape at the local time."""
    z = zipfile.ZipFile(DATA / "referencias/gtfs_schedule.zip")
    rd = lambda n: csv.DictReader(io.TextIOWrapper(z.open(n), "utf-8-sig"))  # noqa: E731
    trips = {r["trip_id"] for r in rd("trips.txt") if r["trip_short_name"] == line and r["shape_id"] == shape and r["service_id"].startswith("S")}
    clock = when.astimezone(RIO).strftime("%H:%M:%S")
    for r in rd("frequencies.txt"):
        if r["trip_id"] in trips and r["start_time"] <= clock < r["end_time"]:
            return int(r["headway_secs"])
    return None


def ride(rows, vehicle: str, origin_t: float, destination: str) -> float | None:
    """Seconds from origin to the same vehicle's next passage at destination."""
    later = [r["t"] for r in rows if r["id_veiculo"] == vehicle and r["stop_id"] == destination and r["t"] > origin_t]
    return min(later) - origin_t if later else None


def find_missed(rows, feeder: str, connecting: str, stop: str):
    """First feeder arrival that just missed the connecting bus and faces a long wait."""
    departures = at(rows, connecting, stop)
    for arrival in at(rows, feeder, stop):
        before = [d for d in departures if d["t"] <= arrival["t"]]
        after = [d for d in departures if d["t"] > arrival["t"]]
        if before and after and arrival["t"] - before[-1]["t"] <= MISSED_WITHIN_S and after[0]["t"] - arrival["t"] >= LONG_WAIT_S:
            return arrival, before[-1], after[0]
    return None


def wait_vs_transfer(case: dict, hold_minutes: float) -> dict:
    """Hold the connecting bus `hold_minutes` at the stop: does the transfer work, and at what cost?

    Gain per transferring passenger = next connecting departure - held departure (same ride after).
    Cost = the hold, paid by everyone already on the connecting bus.
    """
    hold = hold_minutes * 60
    held = epoch(case["connecting_departed_at"]) + hold
    feeder = epoch(case["feeder_arrived_at"])
    ok = held >= feeder + case["min_transfer_seconds"]
    gain = epoch(case["next_connecting_at"]) - held if ok else 0
    return {
        "hold_minutes": hold_minutes,
        "held_departure_at": local(held),
        "transfer_ok": ok,
        "gain_seconds_per_transfer": round(gain),
        "delay_seconds_per_connecting_rider": round(hold),
        # Riders on the held bus that one transfer compensates; demand itself is unknown.
        "break_even_riders_per_transfer": round(gain / hold, 1) if ok and hold else None,
    }


def build(day="2026-11-21", feeder="898", connecting="809", stop="5149O00193C9", destination="5149O00083C0"):
    rows = load_passages(day)
    missed = find_missed(rows, feeder, connecting, stop)
    if missed is None:
        return None
    arrival, gone, nxt = missed
    stops = gtfs()[0]
    feeder_ride = ride(rows, arrival["id_veiculo"], arrival["t"], destination)
    connecting_ride = ride(rows, gone["id_veiculo"], gone["t"], destination)
    when = datetime.fromtimestamp(arrival["t"], timezone.utc)
    case = {
        "id": f"{feeder}-{connecting}-santa-cruz",
        "kind": "connection_at_risk",
        "as_of": local(arrival["t"]),
        "stop_id": stop,
        "stop_name": stops[stop][0],
        "destination_stop_id": destination,
        "destination_name": stops[destination][0],
        "feeder": {"line": feeder, "vehicle_id": arrival["id_veiculo"], "shape_id": arrival["shape_id"], "headsign": arrival["destino"]},
        "connecting": {"line": connecting, "vehicle_id": gone["id_veiculo"], "shape_id": gone["shape_id"], "headsign": gone["destino"]},
        "connecting_departed_at": local(gone["t"]),
        "feeder_arrived_at": local(arrival["t"]),
        "next_connecting_at": local(nxt["t"]),
        "missed_by_seconds": round(arrival["t"] - gone["t"]),
        "wait_for_next_seconds": round(nxt["t"] - arrival["t"]),
        "connecting_gtfs_headway_seconds": gtfs_headway(connecting, gone["shape_id"], when),
        "min_transfer_seconds": 60,
        "alternative": None,
        "source": f"historico/chegadas-observadas-{day}.csv.gz",
        "note": "Base: passagens de veículos. Quantas pessoas fariam a baldeação é desconhecido; o número de pessoas é só ponto de equilíbrio.",
    }
    if serves_after(arrival["shape_id"], stop, destination) and feeder_ride is not None:
        via_next = nxt["t"] + connecting_ride if connecting_ride is not None else None
        case["alternative"] = {
            "action": f"Continuar na {feeder} até {stops[destination][0]}",
            "gtfs_confirms": True,
            "arrival_at_destination": local(arrival["t"] + feeder_ride),
            "arrival_waiting_next_connecting": local(via_next) if via_next else None,
            "saves_seconds": round(via_next - arrival["t"] - feeder_ride) if via_next else None,
        }
    case["simulation"] = wait_vs_transfer(case, 3)
    return case


def main() -> None:
    case = build()
    CASES.mkdir(exist_ok=True)
    path = CASES / "caso-898-809-santa-cruz.json"
    path.write_text(json.dumps(case, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(path)


if __name__ == "__main__":
    main()
