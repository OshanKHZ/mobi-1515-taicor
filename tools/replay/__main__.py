import argparse
import json
import os
from pathlib import Path

import psycopg
from dotenv import load_dotenv

from packages.server.alerts.ingestion import import_signals
from .source import scan

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("scenario", type=Path)
parser.add_argument("--data", type=Path, default=root / ".references/builders-day-rio/mobilidade")
args = parser.parse_args()
scenario = json.loads(args.scenario.read_text(encoding="utf-8"))
signals = scan(args.data, scenario)
if "expected_signals" in scenario:
    fields = ("id", "passage_count", "gap_seconds", "median_seconds")
    observed = sorted(tuple(signal[field] for field in fields) for signal in signals)
    expected = sorted(tuple(signal[field] for field in fields) for signal in scenario["expected_signals"])
    if observed != expected:
        parser.exit(1, f"Scenario mismatch: expected {expected}, observed {observed}\n")
load_dotenv(root / ".env")
with psycopg.connect(os.environ["DATABASE_URL"]) as db:
    import_signals(db, signals)
print(f"Processed {len(signals)} signals.")
