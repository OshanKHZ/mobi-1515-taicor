import json

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .assessment import inspect_route_gps, verification_note
from .config import load_triage
from inference.model_port import ToolSelector

CONFIG, SYSTEM_PROMPT = load_triage()


class NoArguments(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class VerificationArguments(NoArguments):
    reason: str = Field(min_length=1, max_length=500, description="What the reviewer should verify and why.")


ARGUMENTS = {
    "inspect_stop_passages": NoArguments,
    "inspect_route_gps": NoArguments,
    "request_verification": VerificationArguments,
    "propose_notice": NoArguments,
}


def run_agent(alert, assessment, choose: ToolSelector):
    evidence = {step["tool"]: step for step in assessment["steps"]}
    messages = [{"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": json.dumps({"line": alert["line"], "gap_seconds": alert["gap_seconds"]})}]
    trace = []
    consulted = set()
    for _ in range(CONFIG.limits.max_calls):
        try:
            call = choose(messages)
            name = call["function"]["name"]
            call_id = call["id"]
            if not call_id or call["type"] != "function" or name not in CONFIG.tools:
                raise ValueError("Invalid tool call")
            args = ARGUMENTS[name].model_validate_json(call["function"]["arguments"])
        except (ValidationError, ValueError, KeyError, IndexError, TypeError):
            reason = "invalid_tool_call"
            break

        if name == "request_verification":
            trace.append({"tool": name, "reason": args.reason})
            return {"decision": "verify", "reason": "verification_requested", "verification_reason": verification_note(assessment, trace),
                    "mode": "model", "steps": trace}
        if name == "propose_notice":
            if assessment["decision"] == "propose" and consulted == {"inspect_stop_passages", "inspect_route_gps"}:
                return {**assessment, "mode": "model", "steps": [*trace, {"tool": name, "accepted": True}]}
            reason = "proposal_blocked"
            trace.append({"tool": name, "accepted": False})
            break
        if name in consulted:
            reason = "repeated_tool_call"
            break
        result = evidence.get(name)
        if result is None and name == "inspect_route_gps":
            result = inspect_route_gps(alert)
        if result is None:
            reason = "evidence_unavailable"
            break
        consulted.add(name)
        trace.append(result)
        messages.extend([{"role": "assistant", "content": None, "tool_calls": [call]},
                         {"role": "tool", "tool_call_id": call_id, "content": json.dumps(result)}])
    else:
        reason = "investigation_limit"
    return {"decision": "verify", "reason": reason, "verification_reason": verification_note(assessment, trace),
            "mode": "model", "steps": trace}
