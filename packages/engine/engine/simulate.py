"""Wait-vs-leave simulation over a materialized connection case.

Dependency-free so the API can import it without the data stack.
"""
from datetime import datetime, timedelta, timezone

RIO = timezone(timedelta(hours=-3))


def epoch(iso: str) -> float:
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp()


def local(ts: float) -> str:
    return datetime.fromtimestamp(round(ts), timezone.utc).astimezone(RIO).isoformat()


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
