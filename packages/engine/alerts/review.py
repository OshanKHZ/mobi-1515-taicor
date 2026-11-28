from dataclasses import dataclass
from enum import Enum


class Decision(str, Enum):
    APPROVE = "approved"
    REJECT = "rejected"


class ReviewConflict(Exception):
    pass


@dataclass(frozen=True)
class ReviewOutcome:
    decision: Decision
    message: str | None


def decide_review(
    decision: Decision, *, current_status: str, investigation_result: str | None,
    proposal: str, edited_message: str | None = None,
) -> ReviewOutcome:
    if current_status != "pending":
        raise ReviewConflict("Alert already reviewed")
    if decision == Decision.REJECT:
        return ReviewOutcome(decision, None)
    if decision != Decision.APPROVE:
        raise ValueError("Unknown review decision")
    if investigation_result != "propose":
        raise ReviewConflict("Investigate the evidence before approval")
    return ReviewOutcome(decision, edited_message or proposal)
