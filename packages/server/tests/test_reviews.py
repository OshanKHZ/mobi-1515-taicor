"""Review/publish flow against a disposable Postgres.

Runs only with TEST_DATABASE_URL set; the fixture wipes reviews, trail and alerts there.
"""
import os
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient

URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="set TEST_DATABASE_URL to a disposable, migrated database")
TOKEN = "test-token"
AUTH = {"x-review-token": TOKEN}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", URL)
    monkeypatch.setenv("REVIEW_TOKEN", TOKEN)
    seed = (Path(__file__).resolve().parents[1] / "storage/seed_replay.sql").read_text(encoding="utf-8")
    with psycopg.connect(URL) as db:
        db.execute("TRUNCATE alerts, reviews, evidence_trail")
        db.execute(seed)
    from main import app

    return TestClient(app)


def review(client, occurrence_id, decision, **extra):
    return client.post("/api/reviews", headers=AUTH, json={"occurrence_id": occurrence_id, "proposal_version": 1, "decision": decision, **extra})


def test_approve_publishes_alert_readable_by_passengers(client):
    r = review(client, "371-malafaia", "approve", reviewer_note="GPS ok")
    assert r.status_code == 201 and r.json()["alert"]["status"] == "approved"
    # Another browser: public read, no token.
    alerts = client.get("/api/stops/3053O00008C0/alerts").json()
    assert [a["id"] for a in alerts] == ["371-malafaia"] and alerts[0]["message"] and alerts[0]["published_at"]
    assert review(client, "371-malafaia", "approve").status_code == 409


def test_adjust_publishes_edited_text_on_connection(client):
    text = "Continue na 898 atÃ© AntÃ´nio Gomide; a prÃ³xima 809 demora 18 minutos."
    assert review(client, "898-809-santa-cruz", "adjust", final_text=text).status_code == 201
    assert client.get("/api/connections/898-809-santa-cruz/alerts").json()[0]["message"] == text
    assert review(client, "371-malafaia", "adjust").status_code == 422


@pytest.mark.parametrize("decision, status", [("reject", "rejected"), ("needs_verification", "pending")])
def test_non_publishing_decisions_are_recorded_without_alert(client, decision, status):
    r = review(client, "371-malafaia", decision)
    assert r.status_code == 201 and r.json()["review"]["final_text"] is None
    assert r.json()["alert"]["status"] == status
    assert client.get("/api/stops/3053O00008C0/alerts").json() == []


def test_review_requires_token_and_known_alert(client):
    assert client.post("/api/reviews", json={"occurrence_id": "371-malafaia", "decision": "approve", "proposal_version": 1}).status_code == 401
    assert review(client, "nope", "approve").status_code == 404


def test_evidence_trail(client):
    body = {"investigation_id": "inv-1", "tool_name": "get_passages", "params": {"stop_id": "3053O00008C0"}, "summary": "7 passagens"}
    assert client.post("/api/occurrences/371-malafaia/trail", headers=AUTH, json=body).status_code == 201
    trail = client.get("/api/occurrences/371-malafaia/trail", headers=AUTH).json()
    assert [(t["tool_name"], t["params"]) for t in trail] == [("get_passages", {"stop_id": "3053O00008C0"})]
    assert client.get("/api/occurrences/371-malafaia/trail").status_code == 401


def test_investigation_records_trail_and_never_publishes(client, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    body = client.post("/api/investigations", headers=AUTH, json={"occurrence_id": "898-809-santa-cruz"}).json()
    assert body["trail_saved"] and body["recommendation"] == "publish_alert"
    trail = client.get("/api/occurrences/898-809-santa-cruz/trail", headers=AUTH).json()
    assert {t["investigation_id"] for t in trail} == {body["investigation_id"]} and len(trail) == 3
    assert client.get("/api/connections/898-809-santa-cruz/alerts").json() == []


def test_identity_cutover_enforces_roles_and_records_subject(client, monkeypatch):
    from time import time
    from types import SimpleNamespace

    import jwt
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    from access import permissions

    private = Ed25519PrivateKey.generate()
    monkeypatch.setenv("AUTH_ISSUER", "https://issuer.example")
    monkeypatch.setenv("AUTH_AUDIENCE", "urca-api")
    monkeypatch.setenv("AUTH_JWKS_URL", "https://issuer.example/api/auth/jwks")
    monkeypatch.setattr(permissions, "key_store", lambda _: SimpleNamespace(
        get_signing_key_from_jwt=lambda _: SimpleNamespace(key=private.public_key())
    ))

    def bearer(subject, **overrides):
        claims = {"sub": subject, "iss": "https://issuer.example", "aud": "urca-api",
                  "iat": int(time()), "exp": int(time()) + 60, **overrides}
        return {"Authorization": "Bearer " + jwt.encode(claims, private, algorithm="EdDSA")}

    with psycopg.connect(URL) as db:
        db.execute("INSERT INTO access.subject_roles VALUES ('test-analyst', 'analyst'), "
                   "('test-reviewer', 'reviewer') ON CONFLICT DO NOTHING")
    assert client.get("/api/alerts", headers=AUTH).status_code == 401
    for claims in [{"aud": "wrong"}, {"iss": "wrong"}, {"exp": 1}]:
        assert client.get("/api/alerts", headers=bearer("test-reviewer", **claims)).status_code == 401
    assert client.get("/api/alerts", headers=bearer("unassigned")).status_code == 403
    assert client.get("/api/alerts", headers=bearer("test-analyst")).status_code == 200
    body = {"occurrence_id": "371-malafaia", "decision": "approve", "proposal_version": 1}
    assert client.post("/api/reviews", headers=bearer("test-analyst"), json=body).status_code == 403
    legacy_path = "/api/alerts/371-malafaia/review"
    assert client.post(legacy_path, headers=bearer("test-analyst"), json={"decision": "approved", "proposal_version": 1}).status_code == 403
    reviewed = client.post("/api/reviews", headers=bearer("test-reviewer"), json=body)
    assert reviewed.status_code == 201
    assert reviewed.json()["review"]["reviewed_by"] == "test-reviewer"
    assert reviewed.json()["alert"]["reviewed_by"] == "test-reviewer"
    assert client.get("/api/stops/3053O00008C0/notices").status_code == 200

def test_new_investigation_invalidates_prior_review(client, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    result = client.post("/api/investigations", headers=AUTH, json={"occurrence_id": "371-malafaia"})
    assert result.status_code == 201
    version = result.json()["proposal_version"]
    assert version == 2
    assert review(client, "371-malafaia", "approve").status_code == 409
    published = review(client, "371-malafaia", "approve", proposal_version=version)
    assert published.status_code == 201
    assert published.json()["review"]["request_id"] == published.headers["X-Request-ID"]

@pytest.mark.parametrize("alert_id, public_path", [
    ("371-malafaia", "/api/stops/3053O00008C0/alerts"),
    ("898-809-santa-cruz", "/api/connections/898-809-santa-cruz/alerts"),
])
def test_close_only_active_notice(client, monkeypatch, alert_id, public_path):
    monkeypatch.setattr("main.fleet_snapshot", lambda line: {"line": line, "observations": []})
    path = f"/api/alerts/{alert_id}"
    reason = {"reason": "Equipe confirmou o encerramento."}
    assert client.post(path + "/close", json=reason).status_code == 401
    assert client.post(path + "/close", headers=AUTH, json=reason).status_code == 409
    assert review(client, alert_id, "approve").status_code == 201
    follow = client.get(path + "/follow-up", headers=AUTH)
    assert follow.json()["evidence_scope"] == "line_positions"
    assert client.get(public_path).json()
    closed = client.post(path + "/close", headers=AUTH, json=reason)
    assert closed.json()["closure_request_id"] == closed.headers["X-Request-ID"]
    assert closed.json()["closed_by"] == "reviewer:shared"
    assert client.post(path + "/close", headers=AUTH, json=reason).status_code == 409
    assert client.get(public_path).json() == []
    assert client.get("/api/stops/3053O00008C0/notices").json() == []


def test_demo_login_attributes_review_and_revokes_session(client, monkeypatch):
    from storage.provision_demo import provision

    monkeypatch.setenv("DEMO_LOGIN_ENABLED", "true")
    password = "local-test-reviewer"
    provision(password)
    assert client.get("/api/alerts", headers=AUTH).status_code == 401
    assert client.post("/api/auth/login", json={"username": "demo", "password": "invalid"}).status_code == 401
    session = client.post("/api/auth/login", json={"username": "demo", "password": password})
    assert session.status_code == 200
    headers = {"Authorization": "Bearer " + session.json()["token"]}
    reviewed = client.post("/api/alerts/371-malafaia/review", headers=headers,
                           json={"decision": "approved", "proposal_version": 1})
    assert reviewed.json()["reviewed_by"] == "demo:demo"
    with psycopg.connect(URL) as db:
        assert db.execute("SELECT reviewed_by FROM reviews WHERE occurrence_id = '371-malafaia'").fetchone() == ("demo:demo",)
    assert client.post("/api/auth/logout", headers=headers).status_code == 204
    assert client.get("/api/alerts", headers=headers).status_code == 401
    for _ in range(5):
        assert client.post("/api/auth/login", json={"username": "demo", "password": "invalid"}).status_code == 401
    assert client.post("/api/auth/login", json={"username": "demo", "password": password}).status_code == 429


@pytest.mark.parametrize("edited", [False, True])
def test_web_review_records_actual_edit(client, edited):
    alert = next(a for a in client.get("/api/alerts", headers=AUTH).json() if a["id"] == "371-malafaia")
    message = "Updated notice" if edited else alert["proposal"]
    response = client.post("/api/alerts/371-malafaia/review", headers=AUTH,
                           json={"decision": "approved", "message": message, "proposal_version": alert["proposal_version"]})
    assert response.status_code == 200
    with psycopg.connect(URL) as db:
        assert db.execute("SELECT decision, final_text FROM reviews WHERE occurrence_id = %s",
                          (alert["id"],)).fetchone() == ("adjust" if edited else "approve", message)
