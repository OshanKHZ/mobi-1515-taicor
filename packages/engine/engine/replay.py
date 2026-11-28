"""Replay clock and the GPS causality rule.

A GPS record is evidence at instant T only if it was both recorded (`datetime`) and
received by the server (`minuto_utc`) before T — the official Builders Day rule.
Everything else is "later": usable to grade what happened, never as model input.

Passages rebuilt from GPS are vehicle crossings at a stop. They do not measure
boardings, so they are not transfer demand.
"""
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from engine.data import DATA, reference

# Row layout from the official `le_gps`: (t, lat, lon, shape_id, servico, modo, received_minute).
T, RECEIVED = 0, 6


@dataclass(frozen=True)
class ReplayClock:
    now: datetime

    @classmethod
    def at(cls, iso: str) -> "ReplayClock":
        now = datetime.fromisoformat(iso)
        if now.tzinfo is None:
            raise ValueError("Replay instant needs a timezone")
        return cls(now)

    @property
    def ts(self) -> float:
        return self.now.timestamp()


@dataclass(frozen=True)
class EvidenceSlice:
    as_of: datetime
    available: dict[str, list[tuple]]  # model input
    later: dict[str, list[tuple]]  # grading only — never feed to predictions


def is_available(row: tuple, ts: float) -> bool:
    return row[T] < ts and row[RECEIVED] < ts


def as_of(gps: dict[str, list[tuple]], clock: ReplayClock) -> EvidenceSlice:
    available, later = {}, {}
    for vehicle, rows in gps.items():
        for row in rows:
            (available if is_available(row, clock.ts) else later).setdefault(vehicle, []).append(row)
    return EvidenceSlice(clock.now, available, later)


def load_gps(path: str | Path) -> dict[str, list[tuple]]:
    return reference()["le_gps"](str(DATA / path))


def passages(gps: dict[str, list[tuple]], shape_ids: set[str] | None = None) -> list[tuple]:
    """Stop crossings rebuilt with the official algorithm, optionally limited to some shapes."""
    ref = reference()
    stops, seq, shapes, info = gtfs()
    if shape_ids is not None:
        shapes = {s: shapes[s] for s in shape_ids}
    found, _ = ref["chegadas"](gps, stops, seq, shapes, info)
    return found


_gtfs = None


def gtfs():
    global _gtfs
    if _gtfs is None:
        _gtfs = reference()["carrega_gtfs"](DATA / "referencias/gtfs_schedule.zip")
    return _gtfs
