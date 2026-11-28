from types import SimpleNamespace as NS

import anthropic
import httpx
import pytest
from fastapi.testclient import TestClient

from agent import TOOLS, Toolbox, investigate
from main import ARRIVALS, CASES, ROUTES, app

AUTH = {"x-review-token": "test-token"}


def tools():
    return Toolbox(CASES, ARRIVALS, ROUTES)


def call(name, input, id="t1"):
    return NS(type="tool_use", name=name, input=input, id=id)


class FakeClaude:
    """Replays scripted assistant turns and records the requests."""

    def __init__(self, turns):
        self.turns, self.requests = list(turns), []
        self.beta = NS(messages=NS(create=self.create))

    def create(self, **kwargs):
        self.requests.append(kwargs)
        return self.turns.pop(0)


def test_no_tool_can_publish():
    assert {t["name"] for t in TOOLS} == {"get_recent_passages", "get_vehicle_positions", "get_route_serves_stop", "simulate_wait", "submit_proposal"}


def test_fallback_371_drafts_alert_from_gap_vs_median(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    box = tools()
    result = investigate(CASES["371-malafaia"], box)
    assert result["mode"] == "deterministic" and result["fallback_reason"]
    assert result["recommendation"] == "publish_alert"
    assert "371" in result["alert_draft"]["body"] and "Malafaia" in result["alert_draft"]["body"]
    assert "725 s" in result["evidence_used"][0]["summary"] and "296 s" in result["evidence_used"][0]["summary"]
    assert [c["tool_name"] for c in box.calls] == ["get_recent_passages", "get_vehicle_positions"]


def test_fallback_898_suggests_staying_on_898(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    box = tools()
    result = investigate(CASES["898-809-santa-cruz"], box)
    assert result["recommendation"] == "publish_alert"
    assert "continue na 898" in result["alert_draft"]["body"]
    assert {c["tool_name"] for c in box.calls} == {"get_recent_passages", "get_route_serves_stop", "simulate_wait"}


def test_agent_loop_runs_tools_then_submits():
    proposal = {"recommendation": "publish_alert", "alert_draft": {"title": "t", "body": "b"}, "confidence": 0.7,
                "evidence_used": [{"tool": "get_recent_passages", "summary": "gap"}], "rationale": "r"}
    fake = FakeClaude([
        NS(stop_reason="tool_use", model="claude-opus-5-5", content=[call("get_recent_passages", {"stop_id": "3053O00008C0", "direction": "", "as_of": ""})]),
        NS(stop_reason="tool_use", model="claude-opus-5-5", content=[call("submit_proposal", proposal, "t2")]),
    ])
    box = tools()
    result = investigate(CASES["371-malafaia"], box, fake)
    assert result["mode"] == "agent" and result["recommendation"] == "publish_alert"
    assert [c["tool_name"] for c in box.calls] == ["get_recent_passages"]
    tool_result = fake.requests[1]["messages"][2]["content"][0]  # [user, assistant, tool results]
    assert tool_result["type"] == "tool_result" and "725" in tool_result["content"]
    assert fake.requests[0]["model"] == "claude-opus-5-5" and fake.requests[0]["fallbacks"] == "default"


@pytest.mark.parametrize("turn", [
    NS(stop_reason="refusal", model="m", content=[]),
    NS(stop_reason="end_turn", model="m", content=[NS(type="text", text="sem proposta")]),
])
def test_falls_back_when_model_gives_no_proposal(turn):
    result = investigate(CASES["371-malafaia"], tools(), FakeClaude([turn]))
    assert result["mode"] == "deterministic" and result["alert_draft"]["body"]


def test_falls_back_when_claude_is_down():
    class Down:
        beta = NS(messages=NS(create=lambda **_: (_ for _ in ()).throw(anthropic.APIConnectionError(request=httpx.Request("POST", "https://api.anthropic.com")))))

    result = investigate(CASES["898-809-santa-cruz"], tools(), Down())
    assert result["mode"] == "deterministic" and "APIConnectionError" in result["fallback_reason"]


def test_endpoint_requires_token_and_returns_trail(monkeypatch):
    monkeypatch.setenv("REVIEW_TOKEN", "test-token")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    client = TestClient(app)
    assert client.post("/api/investigations", json={"occurrence_id": "371-malafaia"}).status_code == 401
    assert client.post("/api/investigations", headers=AUTH, json={"occurrence_id": "nope"}).status_code == 404
    body = client.post("/api/investigations", headers=AUTH, json={"occurrence_id": "371-malafaia"}).json()
    assert body["investigation_id"] and body["trail"] and body["trail_saved"] is False
