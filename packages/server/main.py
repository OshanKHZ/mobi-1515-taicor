import json
import os
import secrets
import sys
import uuid
from pathlib import Path
from typing import Annotated, Any, Literal

import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, StringConstraints

ENGINE = Path(__file__).resolve().parents[1] / "engine"
sys.path.insert(0, str(ENGINE))
from engine.simulate import wait_vs_transfer  # noqa: E402

from agent import Toolbox, investigate  # noqa: E402

app = FastAPI(title="Central de Mobilidade")

# Cases are computed offline by packages/engine and served read-only.
CASES = {c["id"]: c for c in map(json.loads, (p.read_text(encoding="utf-8") for p in sorted((ENGINE / "cases").glob("caso-*.json"))))}
ROUTES = json.loads((ENGINE / "cases/route-stops.json").read_text(encoding="utf-8"))
ARRIVALS = {a["stop_id"]: a for a in map(json.loads, (p.read_text(encoding="utf-8") for p in (ENGINE / "cases").glob("arrivals-*.json")))}
EVIDENCE_FIELDS = {
    "headway_gap": ["as_of", "gap_seconds", "median_seconds", "ratio", "passages", "last_passage_at",
                    "nearest_upstream_vehicle", "signal_quality", "source", "note"],
    "connection_at_risk": ["as_of", "connecting_departed_at", "feeder_arrived_at", "next_connecting_at", "missed_by_seconds",
                           "wait_for_next_seconds", "connecting_gtfs_headway_seconds", "alternative", "source", "note"],
}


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


class OccurrenceSummary(BaseModel):
    id: str
    kind: Literal["headway_gap", "connection_at_risk"]
    as_of: str
    stop_id: str
    stop_name: str
    title: str


class WaitSimulation(BaseModel):
    occurrence_id: str
    hold_minutes: Annotated[float, Field(ge=0, le=30)] = 3


def case_or_404(occurrence_id: str) -> dict[str, Any]:
    if occurrence_id not in CASES:
        raise HTTPException(404, "Occurrence not found")
    return CASES[occurrence_id]


def title(case: dict[str, Any]) -> str:
    if case["kind"] == "headway_gap":
        return f"{case['line']} no {case['stop_name']} — intervalo fora do habitual"
    return f"{case['feeder']['line']} → {case['connecting']['line']} em {case['stop_name']} — conexão em risco"


@app.get("/api/occurrences", response_model=list[OccurrenceSummary])
def list_occurrences():
    return [{**c, "title": title(c)} for c in CASES.values()]


@app.get("/api/occurrences/{occurrence_id}")
def get_occurrence(occurrence_id: str) -> dict[str, Any]:
    case = case_or_404(occurrence_id)
    return {**case, "title": title(case)}


@app.get("/api/occurrences/{occurrence_id}/evidence")
def get_evidence(occurrence_id: str) -> dict[str, Any]:
    case = case_or_404(occurrence_id)
    return {"occurrence_id": occurrence_id, **{k: case[k] for k in EVIDENCE_FIELDS[case["kind"]]}}


@app.post("/api/simulations/wait")
def simulate_wait(body: WaitSimulation) -> dict[str, Any]:
    case = case_or_404(body.occurrence_id)
    if case["kind"] != "connection_at_risk":
        raise HTTPException(422, "Simulation needs a connection occurrence")
    return {"occurrence_id": case["id"], "alternative": case["alternative"], **wait_vs_transfer(case, body.hold_minutes)}


@app.get("/api/stops/{stop_id}/arrivals")
def stop_arrivals(stop_id: str) -> dict[str, Any]:
    if stop_id not in ARRIVALS:
        raise HTTPException(404, "No replay arrivals for this stop")
    return ARRIVALS[stop_id]


Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
PUBLISHING = {"approve", "adjust"}
PUBLIC_ALERT = "id, scope, line, direction, stop_id, stop_name, connection_id, replay_time, message, published_at"


class ReviewIn(BaseModel):
    occurrence_id: str
    decision: Literal["approve", "adjust", "reject", "needs_verification"]
    reviewer_note: Text | None = None
    final_text: Text | None = None


class EvidenceIn(BaseModel):
    investigation_id: Text
    tool_name: Text
    params: dict[str, Any] = {}
    summary: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


@app.post("/api/reviews", status_code=201, dependencies=[Depends(require_reviewer)])
def create_review(body: ReviewIn):
    if body.decision == "adjust" and body.final_text is None:
        raise HTTPException(422, "Adjust needs final_text")
    with connect() as db:
        alert = db.execute("SELECT * FROM alerts WHERE id = %s FOR UPDATE", (body.occurrence_id,)).fetchone()
        if alert is None:
            raise HTTPException(404, "Alert not found")
        if alert["status"] != "pending":
            raise HTTPException(409, "Alert already reviewed")
        final = (body.final_text or alert["proposal"]) if body.decision in PUBLISHING else None
        review = db.execute(
            "INSERT INTO reviews (occurrence_id, decision, reviewer_note, proposed_text, final_text) "
            "VALUES (%s, %s, %s, %s, %s) RETURNING *",
            (body.occurrence_id, body.decision, body.reviewer_note, alert["proposal"], final),
        ).fetchone()
        if body.decision in PUBLISHING:
            alert = db.execute(
                "UPDATE alerts SET status = 'approved', message = %s, review_id = %s, reviewed_at = now(), "
                "published_at = now() WHERE id = %s RETURNING *",
                (final, review["id"], alert["id"]),
            ).fetchone()
        elif body.decision == "reject":
            alert = db.execute(
                "UPDATE alerts SET status = 'rejected', review_id = %s, reviewed_at = now() WHERE id = %s RETURNING *",
                (review["id"], alert["id"]),
            ).fetchone()
        # needs_verification: decision recorded, alert stays pending for a later review.
        return {"review": review, "alert": alert}


@app.get("/api/stops/{stop_id}/alerts")
def stop_alerts(stop_id: str):
    with connect() as db:
        return db.execute(
            f"SELECT {PUBLIC_ALERT} FROM alerts WHERE stop_id = %s AND status = 'approved' ORDER BY published_at DESC",
            (stop_id,),
        ).fetchall()


@app.get("/api/connections/{connection_id}/alerts")
def connection_alerts(connection_id: str):
    with connect() as db:
        return db.execute(
            f"SELECT {PUBLIC_ALERT} FROM alerts WHERE connection_id = %s AND status = 'approved' ORDER BY published_at DESC",
            (connection_id,),
        ).fetchall()


@app.post("/api/occurrences/{occurrence_id}/trail", status_code=201, dependencies=[Depends(require_reviewer)])
def add_evidence(occurrence_id: str, body: EvidenceIn):
    case_or_404(occurrence_id)
    with connect() as db:
        return db.execute(
            "INSERT INTO evidence_trail (occurrence_id, investigation_id, tool_name, params, summary) "
            "VALUES (%s, %s, %s, %s, %s) RETURNING *",
            (occurrence_id, body.investigation_id, body.tool_name, Jsonb(body.params), body.summary),
        ).fetchone()


@app.get("/api/occurrences/{occurrence_id}/trail", dependencies=[Depends(require_reviewer)])
def list_evidence(occurrence_id: str):
    with connect() as db:
        return db.execute(
            "SELECT * FROM evidence_trail WHERE occurrence_id = %s ORDER BY consulted_at, id", (occurrence_id,)
        ).fetchall()


class InvestigationIn(BaseModel):
    occurrence_id: str


@app.post("/api/investigations", status_code=201, dependencies=[Depends(require_reviewer)])
def create_investigation(body: InvestigationIn):
    """Run the agent on an occurrence. It only proposes; publishing stays in POST /api/reviews."""
    case = case_or_404(body.occurrence_id)
    tools = Toolbox(CASES, ARRIVALS, ROUTES)
    result = investigate({**case, "title": title(case)}, tools)
    investigation_id = str(uuid.uuid4())
    trail_saved = False
    if os.environ.get("DATABASE_URL"):
        try:
            with connect() as db:
                for call in tools.calls:
                    db.execute(
                        "INSERT INTO evidence_trail (occurrence_id, investigation_id, tool_name, params, summary) "
                        "VALUES (%s, %s, %s, %s, %s)",
                        (case["id"], investigation_id, call["tool_name"], Jsonb(call["params"]), call["summary"]),
                    )
            trail_saved = True
        except psycopg.Error:
            pass  # the proposal is still useful; trail_saved=false tells the Central it was not recorded
    return {"investigation_id": investigation_id, **result, "trail": tools.calls, "trail_saved": trail_saved}
