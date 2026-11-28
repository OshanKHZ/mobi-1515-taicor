from collections.abc import Mapping, Sequence


def estimate_arrivals(
    line: str,
    stops: Sequence[str],
    position_estimates: Sequence[float | None],
    segment_seconds: Mapping[tuple[str, str, str], float],
) -> list[float | None]:
    """Estimate UTC arrival epochs for an ordered sequence of upcoming stops."""
    if len(stops) != len(position_estimates):
        raise ValueError("Each stop requires a position estimate or None")
    estimates = []
    for index, (stop, fallback) in enumerate(zip(stops, position_estimates)):
        arrival = fallback
        if index and estimates[-1] is not None:
            previous = estimates[-1]
            duration = segment_seconds.get((line, stops[index - 1], stop))
            if duration is not None and duration > 0:
                arrival = previous + duration
            elif fallback is not None:
                arrival = max(previous, fallback)
        estimates.append(arrival)
    return estimates
