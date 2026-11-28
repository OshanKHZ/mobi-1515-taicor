from datetime import datetime, timedelta, timezone
from functools import lru_cache
from time import sleep
from typing import Annotated

import httpx
from fastapi import APIRouter, HTTPException, Path, Response

router = APIRouter()
SOURCE = "https://its.mobilidade.rio/v1/geolocalizacao/veiculos"
FIELDS = ("id_veiculo", "servico", "sentido", "latitude", "longitude", "velocidade",
          "shape_id", "direction_id", "datetime", "datetime_servidor")


@lru_cache(maxsize=256)
def positions(line: str, minute: str):
    params = {"modo": "onibus", "servico": line, "minuto_utc": minute, "limit": 5000}
    records = []
    unavailable = set()
    with httpx.Client(timeout=8, headers={"User-Agent": "URCA/1.0"}) as client:
        for page in range(3):
            if page:
                sleep(0.3)
            result = client.get(SOURCE, params=params)
            result.raise_for_status()
            payload = result.json()
            records.extend({key: row.get(key) for key in FIELDS} for row in payload["data"] if str(row.get("servico")) == line)
            unavailable.update(k for k, status in payload["providers_status"].items() if status != "ok")
            cursor = payload["next_cursor"]
            if not cursor:
                break
            params["cursor"] = cursor
    return {"source": SOURCE, "line": line, "received_minute_utc": minute,
            "partial": bool(cursor or unavailable), "unavailable_providers": sorted(unavailable),
            "observations": records}


def fleet_snapshot(line: str):
    now = datetime.now(timezone.utc)
    minute = (now - timedelta(minutes=1)).strftime("%Y-%m-%dT%H:%M:00Z")
    try:
        snapshot = positions(line, minute)
    except (httpx.HTTPError, KeyError, ValueError, TypeError) as exc:
        raise HTTPException(503, "Live fleet data unavailable") from exc
    latest = None
    for row in snapshot["observations"]:
        try:
            fix = datetime.fromisoformat(row["datetime"].replace("Z", "+00:00"))
        except (AttributeError, ValueError):
            continue
        if fix.tzinfo and fix <= now and (latest is None or fix > latest):
            latest = fix
    return {**snapshot, "latest_fix_at": latest,
            "freshness": "unknown" if latest is None else "stale" if (now - latest).total_seconds() > 120 else "recent"}


@router.get("/api/fleet/lines/{line}/positions")
def live_positions(line: Annotated[str, Path(min_length=1, max_length=32)], response: Response):
    response.headers["Cache-Control"] = "public, max-age=10"
    return fleet_snapshot(line)
