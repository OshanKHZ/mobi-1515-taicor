import os
import secrets
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel, StringConstraints

from investigations.agent import ARGUMENTS, CONFIG, run_agent
from inference.model_adapters import make_selector
from inference.model_port import ModelUnavailable
from investigations.assessment import investigate
from packages.engine.alerts.review import Decision, ReviewConflict
from storage.connection import connect
from storage.reviews import record_review

router = APIRouter()


def require_reviewer(x_review_token: Annotated[str | None, Header()] = None):
    token = os.environ.get("REVIEW_TOKEN")
    if not token or not secrets.compare_digest((x_review_token or "").encode(), token.encode()):
        raise HTTPException(401, "Review token required")


class Review(BaseModel):
    decision: Decision
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)] | None = None


@router.get("/api/alerts", dependencies=[Depends(require_reviewer)])
def list_alerts():
    with connect() as db:
        return db.execute("SELECT * FROM alerts ORDER BY id").fetchall()


@router.post("/api/alerts/{alert_id}/investigate", dependencies=[Depends(require_reviewer)])
def investigate_alert(alert_id: str):
    with connect() as db:
        row = db.execute("SELECT * FROM alerts WHERE id = %s", (alert_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "Alert not found")
    if row["status"] != "pending":
        raise HTTPException(409, "Alert already reviewed")
    try:
        selector = make_selector(CONFIG, ARGUMENTS)
        result = run_agent(row, investigate(row), selector)
        result["source"] = {"agent": CONFIG.name, "provider": CONFIG.model.provider, "model_id": CONFIG.model.id,
                            "completed_at": datetime.now(timezone.utc).isoformat()}
    except ModelUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    with connect() as db:
        updated = db.execute(
            "UPDATE alerts SET investigation = %s, proposal = %s WHERE id = %s AND status = 'pending' "
            "AND evidence IS NOT DISTINCT FROM %s AND investigation IS NOT DISTINCT FROM %s RETURNING id",
            (Jsonb(result), result.get("message", ""), alert_id, Jsonb(row["evidence"]) if row["evidence"] is not None else None,
             Jsonb(row["investigation"]) if row["investigation"] is not None else None),
        ).fetchone()
        if not updated:
            raise HTTPException(409, "Alert changed during investigation")
    return result


@router.post("/api/alerts/{alert_id}/review", dependencies=[Depends(require_reviewer)])
def review_alert(alert_id: str, review: Review):
    try:
        alert = record_review(alert_id, review.decision, review.message)
    except ReviewConflict as conflict:
        raise HTTPException(409, str(conflict)) from conflict
    if alert is None:
        raise HTTPException(404, "Alert not found")
    return alert



@router.get("/api/alerts/{alert_id}/history", dependencies=[Depends(require_reviewer)])
def alert_history(alert_id: str):
    with connect() as db:
        if not db.execute("SELECT 1 FROM alerts WHERE id = %s", (alert_id,)).fetchone():
            raise HTTPException(404, "Alert not found")
        return db.execute(
            "SELECT id, event, occurred_at, actor, request_id, snapshot FROM alert_events "
            "WHERE alert_id = %s ORDER BY id", (alert_id,),
        ).fetchall()
