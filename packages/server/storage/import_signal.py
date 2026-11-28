import json
import os
import subprocess
import sys
from datetime import datetime
from pathlib import Path

import psycopg
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[3] / ".env")
if sys.argv[1:] == ["--replay"]:
    engine = Path(__file__).resolve().parents[2] / "engine/replay.py"
    signal = json.loads(subprocess.check_output([sys.executable, str(engine)]))
else:
    signal = json.load(sys.stdin)
if signal is None:
    print("No headway gap detected.")
    sys.exit(0)

replay_time = datetime.fromisoformat(signal["as_of"]).time()
minutes = signal["gap_seconds"] // 60
proposal = (
    f"No replay das {replay_time:%Hh%M}, a linha {signal['line']} está há {minutes} minutos "
    f"sem passagem registrada no {signal['stop_name']}, sentido {signal['direction']}."
)
with psycopg.connect(os.environ["DATABASE_URL"]) as db:
    db.execute(
        """
        INSERT INTO alerts (id, line, direction, stop_id, stop_name, replay_time,
                            gap_seconds, median_seconds, proposal)
        VALUES (%(id)s, %(line)s, %(direction)s, %(stop_id)s, %(stop_name)s,
                %(replay_time)s, %(gap_seconds)s, %(median_seconds)s, %(proposal)s)
        ON CONFLICT (id) DO UPDATE SET gap_seconds = excluded.gap_seconds,
            median_seconds = excluded.median_seconds, proposal = excluded.proposal
        WHERE alerts.status = 'pending'
        """,
        {**signal, "replay_time": replay_time, "proposal": proposal},
    )
