import json
import os
import sys
import uuid
from pathlib import Path
from typing import Annotated, Any, Literal

import psycopg
from fastapi.middleware.cors import CORSMiddleware
from live_fleet import fleet_snapshot, router as fleet_router
from telemetry import trace_request, request_id
from fastapi import Depends, FastAPI, HTTPException
from access.demo import router as demo_router
from access.permissions import require
from storage.connection import connect
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, StringConstraints

ENGINE = Path(__file__).resolve().parents[1] / "engine"
sys.path.insert(0, str(ENGINE))
from engine.simulate import wait_vs_transfer  # noqa: E402

from agent import Toolbox, investigate  # noqa: E402

app = FastAPI(title="Central de Mobilidade")

app.include_router(fleet_router)
app.include_router(demo_router)
app.middleware("http")(trace_request)
origins = [item.strip() for item in os.getenv("WEB_ORIGINS", "").split(",") if item.strip()]
if "*" in origins:
    raise ValueError("WEB_ORIGINS requires explicit origins")
if origins:
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
                       allow_headers=["Authorization", "Content-Type", "X-Review-Token"],
                       expose_headers=["X-Request-ID"])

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


class Review(BaseModel):
    proposal_version: int = Field(gt=0, strict=True)
    decision: Literal["approved", "rejected"]
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)] | None = None


@app.get("/api/health")
def health():
    with connect() as db:
        db.execute("SELECT 1 FROM alerts LIMIT 1")
    return {"status": "ok"}


@app.get("/api/alerts", dependencies=[Depends(require("alerts.read"))])
def list_alerts():
    with connect() as db:
        return db.execute("SELECT * FROM alerts ORDER BY id").fetchall()


@app.post("/api/alerts/{alert_id}/review")
def review_alert(alert_id: str, review: Review, subject: Annotated[str, Depends(require("alerts.review"))]):
    decision = "reject" if review.decision == "rejected" else ("adjust" if review.message else "approve")
    result = create_review(ReviewIn(occurrence_id=alert_id, decision=decision,
                                    proposal_version=review.proposal_version, final_text=review.message), subject)
    return result["alert"]



@app.get("/api/stops/{stop_id}/notices")
def stop_notices(stop_id: str):
    with connect() as db:
        return db.execute(
            "SELECT line, direction, stop_name, replay_time, message FROM alerts "
            "WHERE stop_id = %s AND status = 'approved' AND closed_at IS NULL ORDER BY reviewed_at DESC",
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


class NoticeClosure(BaseModel):
    reason: Text


@app.get("/api/alerts/{alert_id}/follow-up", dependencies=[Depends(require("alerts.read"))])
def follow_up(alert_id: str):
    with connect() as db:
        alert = db.execute(
            "SELECT line, stop_id, direction, published_at, closed_at, status FROM alerts WHERE id = %s",
            (alert_id,),
        ).fetchone()
    if alert is None:
        raise HTTPException(404, "Alert not found")
    if alert["status"] != "approved" or alert["closed_at"] is not None:
        raise HTTPException(409, "Notice is not active")
    return {"alert_id": alert_id, "stop_id": alert["stop_id"], "direction": alert["direction"],
            "published_at": alert["published_at"], "evidence_scope": "line_positions",
            "fleet": fleet_snapshot(alert["line"])}


@app.post("/api/alerts/{alert_id}/close")
def close_notice(alert_id: str, body: NoticeClosure, subject: Annotated[str, Depends(require("alerts.review"))]):
    with connect() as db:
        alert = db.execute("SELECT status, closed_at FROM alerts WHERE id = %s FOR UPDATE", (alert_id,)).fetchone()
        if alert is None:
            raise HTTPException(404, "Alert not found")
        if alert["status"] != "approved" or alert["closed_at"] is not None:
            raise HTTPException(409, "Notice is not active")
        return db.execute(
            "UPDATE alerts SET closed_at = now(), closed_by = %s, closure_reason = %s, closure_request_id = %s "
            "WHERE id = %s RETURNING id, closed_at, closed_by, closure_reason, closure_request_id",
            (subject, body.reason, request_id.get(), alert_id),
        ).fetchone()


class ReviewIn(BaseModel):
    proposal_version: int = Field(gt=0, strict=True)
    occurrence_id: str
    decision: Literal["approve", "adjust", "reject", "needs_verification"]
    reviewer_note: Text | None = None
    final_text: Text | None = None


class EvidenceIn(BaseModel):
    investigation_id: Text
    tool_name: Text
    params: dict[str, Any] = {}
    summary: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


@app.post("/api/reviews", status_code=201)
def create_review(body: ReviewIn, subject: Annotated[str, Depends(require("alerts.review"))]):
    if body.decision == "adjust" and body.final_text is None:
        raise HTTPException(422, "Adjust needs final_text")
    with connect() as db:
        alert = db.execute("SELECT * FROM alerts WHERE id = %s FOR UPDATE", (body.occurrence_id,)).fetchone()
        if alert is None:
            raise HTTPException(404, "Alert not found")
        if alert["status"] != "pending":
            raise HTTPException(409, "Alert already reviewed")
        if alert["proposal_version"] != body.proposal_version:
            raise HTTPException(409, "Proposal changed. Reload before reviewing")
        if body.decision in PUBLISHING and alert["recommendation"] in ("needs_verification", "no_action"):
            raise HTTPException(409, "Investigation did not recommend publication")
        final = (body.final_text or alert["proposal"]) if body.decision in PUBLISHING else None
        decision = body.decision
        if decision in PUBLISHING:
            decision = "approve" if final == alert["proposal"] else "adjust"
        review = db.execute(
            "INSERT INTO reviews (occurrence_id, decision, reviewer_note, proposed_text, final_text, reviewed_by, proposal_version, request_id) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING *",
            (body.occurrence_id, decision, body.reviewer_note, alert["proposal"], final, subject, body.proposal_version, request_id.get()),
        ).fetchone()
        if body.decision in PUBLISHING:
            alert = db.execute(
                "UPDATE alerts SET status = 'approved', message = %s, review_id = %s, reviewed_at = now(), "
                "published_at = now(), reviewed_by = %s WHERE id = %s RETURNING *",
                (final, review["id"], subject, alert["id"]),
            ).fetchone()
        elif body.decision == "reject":
            alert = db.execute(
                "UPDATE alerts SET status = 'rejected', review_id = %s, reviewed_at = now(), reviewed_by = %s WHERE id = %s RETURNING *",
                (review["id"], subject, alert["id"]),
            ).fetchone()
        # needs_verification: decision recorded, alert stays pending for a later review.
        return {"review": review, "alert": alert}


@app.get("/api/stops/{stop_id}/alerts")
def stop_alerts(stop_id: str):
    with connect() as db:
        return db.execute(
            f"SELECT {PUBLIC_ALERT} FROM alerts WHERE stop_id = %s AND status = 'approved' AND closed_at IS NULL ORDER BY published_at DESC",
            (stop_id,),
        ).fetchall()


@app.get("/api/connections/{connection_id}/alerts")
def connection_alerts(connection_id: str):
    with connect() as db:
        return db.execute(
            f"SELECT {PUBLIC_ALERT} FROM alerts WHERE connection_id = %s AND status = 'approved' AND closed_at IS NULL ORDER BY published_at DESC",
            (connection_id,),
        ).fetchall()


@app.post("/api/occurrences/{occurrence_id}/trail", status_code=201, dependencies=[Depends(require("alerts.investigate"))])
def add_evidence(occurrence_id: str, body: EvidenceIn):
    case_or_404(occurrence_id)
    with connect() as db:
        return db.execute(
            "INSERT INTO evidence_trail (occurrence_id, investigation_id, tool_name, params, summary, request_id) "
            "VALUES (%s, %s, %s, %s, %s, %s) RETURNING *",
            (occurrence_id, body.investigation_id, body.tool_name, Jsonb(body.params), body.summary, request_id.get()),
        ).fetchone()


@app.get("/api/occurrences/{occurrence_id}/trail", dependencies=[Depends(require("alerts.read"))])
def list_evidence(occurrence_id: str):
    with connect() as db:
        return db.execute(
            "SELECT * FROM evidence_trail WHERE occurrence_id = %s ORDER BY consulted_at, id", (occurrence_id,)
        ).fetchall()


class InvestigationIn(BaseModel):
    occurrence_id: str


@app.post("/api/investigations", status_code=201, dependencies=[Depends(require("alerts.investigate"))])
def create_investigation(body: InvestigationIn):
    """Run the agent on an occurrence. It only proposes; publishing stays in POST /api/reviews."""
    case = case_or_404(body.occurrence_id)
    tools = Toolbox(CASES, ARRIVALS, ROUTES)
    initial_version = None
    if os.getenv("DATABASE_URL"):
        with connect() as db:
            row = db.execute("SELECT proposal_version, status FROM alerts WHERE id = %s", (case["id"],)).fetchone()
            if row:
                if row["status"] != "pending":
                    raise HTTPException(409, "Alert already reviewed")
                initial_version = row["proposal_version"]
    result = investigate({**case, "title": title(case)}, tools)
    investigation_id = str(uuid.uuid4())
    version = None
    trail_saved = False
    if os.environ.get("DATABASE_URL"):
        try:
            with connect() as db:
                if initial_version is not None:
                    updated = db.execute(
                        "UPDATE alerts SET proposal = %s, recommendation = %s, proposal_version = proposal_version + 1 "
                        "WHERE id = %s AND status = 'pending' AND proposal_version = %s RETURNING proposal_version",
                        (result["alert_draft"]["body"], result["recommendation"], case["id"], initial_version),
                    ).fetchone()
                    if not updated:
                        raise HTTPException(409, "Alert changed during investigation")
                    version = updated["proposal_version"]
                for call in tools.calls:
                    db.execute(
                        "INSERT INTO evidence_trail (occurrence_id, investigation_id, tool_name, params, summary, request_id) "
                        "VALUES (%s, %s, %s, %s, %s, %s)",
                        (case["id"], investigation_id, call["tool_name"], Jsonb(call["params"]), call["summary"], request_id.get()),
                    )
            trail_saved = True
        except psycopg.Error:
            if initial_version is not None:
                raise HTTPException(503, "Could not save investigation")
            version = None
    return {"investigation_id": investigation_id, **result, "trail": tools.calls, "trail_saved": trail_saved, "proposal_version": version}
