from fastapi import FastAPI

from alerts.routes import router as alerts
from notices.routes import router as notices
from storage.connection import connect

app = FastAPI(title="Central de Mobilidade")
from telemetry import trace_request

app.middleware("http")(trace_request)
app.include_router(alerts)
app.include_router(notices)


@app.get("/api/health")
def health():
    with connect() as db:
        db.execute("SELECT 1 FROM alerts LIMIT 1")
    return {"status": "ok"}
