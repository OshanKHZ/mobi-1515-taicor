import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from alerts.routes import router as alerts
from notices.routes import router as notices
from storage.connection import connect
from telemetry import trace_request

app = FastAPI(title="Central de Mobilidade")
origins = [value.strip() for value in os.getenv("WEB_ORIGINS", "").split(",") if value.strip()]
if "*" in origins:
    raise ValueError("WEB_ORIGINS requires explicit frontend origins")
if origins:
    app.add_middleware(
        CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"], expose_headers=["X-Request-ID"],
    )

app.middleware("http")(trace_request)
app.include_router(alerts)
app.include_router(notices)


@app.get("/api/health")
def health():
    with connect() as db:
        db.execute("SELECT 1 FROM alerts LIMIT 1")
    return {"status": "ok"}
