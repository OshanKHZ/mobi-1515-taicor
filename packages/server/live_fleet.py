import asyncio
import random
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from time import monotonic
from typing import Annotated
from uuid import uuid4

import httpx
import psycopg
from fastapi import APIRouter, HTTPException, Path, Response

from storage import fleet

router = APIRouter()
SOURCE = "https://its.mobilidade.rio/v1/geolocalizacao/veiculos"
FIELDS = ("id_veiculo", "servico", "sentido", "latitude", "longitude", "velocidade",
          "shape_id", "direction_id", "datetime", "datetime_servidor")
BUDGET_SECONDS = 5


def retry_after(value):
    try:
        return max(1, int(value))
    except (TypeError, ValueError):
        try:
            return max(1, (parsedate_to_datetime(value) - datetime.now(timezone.utc)).total_seconds())
        except (TypeError, ValueError, OverflowError):
            return 5


async def fetch_page(client, params, deadline, retries):
    while True:
        wait = fleet.acquire_slot()
        if wait is None or monotonic() + wait >= deadline:
            return None
        if wait:
            await asyncio.sleep(wait)
            continue
        remaining = deadline - monotonic()
        if remaining <= 0:
            return None
        try:
            response = await asyncio.wait_for(client.get(SOURCE, params=params), remaining)
            if response.status_code == 429:
                fleet.pause(retry_after(response.headers.get("Retry-After")))
                return None
            if response.status_code not in (502, 503, 504):
                response.raise_for_status()
                return response.json()
        except (httpx.TransportError, asyncio.TimeoutError):
            pass
        if retries[0] >= 2:
            return None
        delay = random.uniform(0, 0.25 * 2 ** retries[0])
        retries[0] += 1
        if monotonic() + delay >= deadline:
            return None
        await asyncio.sleep(delay)


async def collect(line, minute, deadline):
    params = {"modo": "onibus", "servico": line, "minuto_utc": minute, "limit": 5000}
    observations = []
    unavailable = set()
    retries = [0]
    pages = 0
    cursor = None
    async with httpx.AsyncClient(timeout=BUDGET_SECONDS, headers={"User-Agent": "URCA/1.0"}) as client:
        for _ in range(3):
            try:
                page = await fetch_page(client, params, deadline, retries)
                if page is None:
                    break
                batch = [{key: row.get(key) for key in FIELDS} for row in page["data"] if str(row["servico"]) == line]
                failures = {k for k, status in page["providers_status"].items() if status != "ok"}
                cursor = page["next_cursor"]
            except (httpx.HTTPError, KeyError, ValueError, AttributeError, TypeError):
                break
            pages += 1
            observations.extend(batch)
            unavailable.update(failures)
            if not cursor:
                break
            params["cursor"] = cursor
    if pages:
        return {"source": SOURCE, "line": line, "received_minute_utc": minute, "partial": bool(cursor or unavailable),
                "collected_at": datetime.now(timezone.utc).isoformat(),
                "unavailable_providers": sorted(unavailable), "observations": observations}


def describe(snapshot, line, minute, cached, state):
    snapshot = snapshot or {"source": SOURCE, "line": line, "received_minute_utc": None, "collected_at": None,
                            "observations": [], "partial": True, "unavailable_providers": []}
    now = datetime.now(timezone.utc)
    latest = None
    for row in snapshot["observations"]:
        try:
            fix = datetime.fromisoformat(row["datetime"].replace("Z", "+00:00"))
        except (AttributeError, ValueError):
            continue
        if fix.tzinfo and fix <= now and (latest is None or fix > latest):
            latest = fix
    return {**snapshot, "requested_minute_utc": minute, "from_cache": cached, "state": state,
            "latest_fix_at": latest, "freshness": "unknown" if latest is None else
            "stale" if (now - latest).total_seconds() > 120 else "recent"}


def fleet_snapshot(line: str):
    deadline = monotonic() + BUDGET_SECONDS
    minute = (datetime.now(timezone.utc) - timedelta(minutes=1)).strftime("%Y-%m-%dT%H:%M:00Z")
    owner = uuid4()
    try:
        claimed, previous, updating = fleet.claim(line, minute, owner)
        if claimed:
            snapshot = asyncio.run(collect(line, minute, deadline))
            fleet.finish(line, owner, snapshot)
            if snapshot is not None:
                return describe(snapshot, line, minute, False, "available")
        if updating:
            return describe(previous, line, minute, previous is not None, "updating")
        if previous is not None:
            state = "available" if previous["received_minute_utc"] == minute else "source_unavailable"
            return describe(previous, line, minute, True, state)
    except (psycopg.Error, KeyError) as exc:
        raise HTTPException(503, "Fleet cache unavailable") from exc
    raise HTTPException(503, "Live fleet data unavailable")


@router.get("/api/fleet/lines/{line}/positions")
def live_positions(line: Annotated[str, Path(min_length=1, max_length=32)], response: Response):
    result = fleet_snapshot(line)
    response.headers["Cache-Control"] = "no-store" if result["state"] != "available" else "public, max-age=10"
    return result
