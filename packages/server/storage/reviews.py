from packages.engine.alerts.review import Decision, ReviewConflict, decide_review
from .connection import connect


def record_review(alert_id: str, decision: Decision, edited_message: str | None, proposal_version: int, subject: str):
    with connect() as db:
        alert = db.execute(
            "SELECT status, investigation, proposal, proposal_version FROM alerts WHERE id = %s FOR UPDATE",
            (alert_id,),
        ).fetchone()
        if alert is None:
            return None

        if alert["proposal_version"] != proposal_version:
            raise ReviewConflict("Proposal changed. Reload the alert before reviewing.")

        outcome = decide_review(
            decision,
            current_status=alert["status"],
            investigation_result=(alert["investigation"] or {}).get("decision"),
            proposal=alert["proposal"],
            edited_message=edited_message,
        )
        return db.execute(
            "UPDATE alerts SET status = %s, message = %s, reviewed_at = now(), reviewed_by = %s WHERE id = %s RETURNING *",
            (outcome.decision.value, outcome.message, subject, alert_id),
        ).fetchone()
