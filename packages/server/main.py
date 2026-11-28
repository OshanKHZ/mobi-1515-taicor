import os
import secrets
from typing import Annotated, Literal

import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException
from psycopg.rows import dict_row
from pydantic import BaseModel, StringConstraints

app = FastAPI(title="Central de Mobilidade")


def connect():
    return psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row, connect_timeout=5)


def require_reviewer(x_review_token: Annotated[str | None, Header()] = None):
    token = os.environ.get("REVIEW_TOKEN")
    if not token or not secrets.compare_digest((x_review_token or "").encode(), token.encode()):
        raise HTTPException(401, "Review token required")


class Review(BaseModel):
    decision: Literal["approved", "rejected"]
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)] | None = None


@app.get("/api/health")
def health():
    with connect() as db:
        db.execute("SELECT 1 FROM alerts LIMIT 1")
    return {"status": "ok"}


@app.get("/api/alerts", dependencies=[Depends(require_reviewer)])
def list_alerts():
    with connect() as db:
        return db.execute("SELECT * FROM alerts ORDER BY id").fetchall()


@app.post("/api/alerts/{alert_id}/review", dependencies=[Depends(require_reviewer)])
def review_alert(alert_id: str, review: Review):
    with connect() as db:
        row = db.execute("SELECT * FROM alerts WHERE id = %s FOR UPDATE", (alert_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Alert not found")
        if row["status"] != "pending":
            raise HTTPException(409, "Alert already reviewed")
        message = (review.message or row["proposal"]) if review.decision == "approved" else None
        return db.execute(
            "UPDATE alerts SET status = %s, message = %s, reviewed_at = now() WHERE id = %s RETURNING *",
            (review.decision, message, alert_id),
        ).fetchone()


@app.get("/api/stops/{stop_id}/notices")
def stop_notices(stop_id: str):
    with connect() as db:
        return db.execute(
            "SELECT line, direction, stop_name, replay_time, message FROM alerts "
            "WHERE stop_id = %s AND status = 'approved' ORDER BY reviewed_at DESC",
            (stop_id,),
        ).fetchall()
