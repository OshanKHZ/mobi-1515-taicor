from statistics import median


def measure_headway(passages, cutoff, minimum_passages, multiplier):
    times = sorted(round(value) for value in passages if value < cutoff)
    if len(times) < minimum_passages:
        return None
    typical = median(b - a for a, b in zip(times, times[1:]))
    gap = int(cutoff) - times[-1]
    if typical < 1 or gap < multiplier * typical:
        return None
    return {"gap_seconds": gap, "median_seconds": round(typical), "passages": times}
