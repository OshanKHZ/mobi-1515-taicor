import os
import runpy
from functools import cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DATA = Path(os.environ.get("MOBILIDADE_DATA", ROOT / ".references/builders-day-rio/mobilidade"))


@cache
def reference() -> dict:
    """Official parsing helpers (GTFS, GPS, passages) from the Builders Day scripts.

    Reused as-is so our passages match how the judges rebuild arrivals.
    """
    return runpy.run_path(str(DATA / "scripts/chegadas_observadas.py"))
