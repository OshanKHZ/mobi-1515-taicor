from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_openapi_lists_demo_endpoints():
    paths = client.get("/openapi.json").json()["paths"]
    for path in ["/api/health", "/api/occurrences", "/api/occurrences/{occurrence_id}",
                 "/api/occurrences/{occurrence_id}/evidence", "/api/simulations/wait", "/api/stops/{stop_id}/arrivals"]:
        assert path in paths


def test_lists_both_demo_cases():
    ids = {o["id"] for o in client.get("/api/occurrences").json()}
    assert ids == {"371-malafaia", "898-809-santa-cruz"}


def test_malafaia_evidence_has_gap_vs_median():
    body = client.get("/api/occurrences/371-malafaia/evidence").json()
    assert (body["gap_seconds"], body["median_seconds"]) == (725, 296)
    assert body["signal_quality"]


def test_connection_simulation_returns_alternative_and_gain():
    body = client.post("/api/simulations/wait", json={"occurrence_id": "898-809-santa-cruz", "hold_minutes": 3}).json()
    assert body["transfer_ok"] and body["gain_seconds_per_transfer"] == 1001
    assert body["alternative"]["action"] == "Continuar na 898 até Antônio Gomide"


def test_errors_are_clear():
    assert client.get("/api/occurrences/nope").status_code == 404
    assert client.post("/api/simulations/wait", json={"occurrence_id": "371-malafaia"}).status_code == 422
    assert client.post("/api/simulations/wait", json={"occurrence_id": "898-809-santa-cruz", "hold_minutes": -1}).status_code == 422
    assert client.get("/api/stops/nope/arrivals").status_code == 404


def test_arrivals_show_gps_freshness():
    body = client.get("/api/stops/3053O00008C0/arrivals").json()
    assert body["gps_updated_at"] <= body["as_of"] and body["arrivals"]
