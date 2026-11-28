import json
import logging
from contextvars import ContextVar
from time import monotonic
from uuid import uuid4

from fastapi import Request

request_id = ContextVar("request_id", default=None)
logger = logging.getLogger("uvicorn.error")


async def trace_request(request: Request, call_next):
    identifier = str(uuid4())
    token = request_id.set(identifier)
    start = monotonic()
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        response.headers["X-Request-ID"] = identifier
        return response
    finally:
        route = request.scope.get("route")
        logger.info(json.dumps({
            "event": "http.request", "request_id": identifier,
            "method": request.method, "route": getattr(route, "path", None),
            "status": status, "duration_ms": round((monotonic() - start) * 1000, 1),
        }))
        request_id.reset(token)
