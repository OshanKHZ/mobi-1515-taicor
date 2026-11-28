import hashlib
import os
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from storage.connection import connect

router = APIRouter(prefix="/api/auth")
bearer = HTTPBearer(auto_error=False)


def enabled():
    return os.getenv("DEMO_LOGIN_ENABLED") == "true" and not any(
        os.getenv(key) for key in ("AUTH_ISSUER", "AUTH_AUDIENCE", "AUTH_JWKS_URL")
    )


def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=1, maxmem=64 * 1024**2)


def digest(token):
    return hashlib.sha256(token.encode()).digest()


class Login(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)


@router.post("/login")
def login(body: Login, response: Response):
    if not enabled():
        raise HTTPException(503, "Demo login disabled")
    username = body.username.strip().lower()
    with connect() as db:
        account = db.execute(
            "SELECT *, window_start > now() - interval '1 minute' AS recent FROM access.demo_accounts "
            "WHERE username = %s FOR UPDATE", (username,),
        ).fetchone()
        if account and account["recent"] and account["failures"] >= 5:
            raise HTTPException(429, "Try again later", headers={"Retry-After": "60"})
        valid = account and secrets.compare_digest(password_hash(body.password, account["salt"]), account["password_hash"])
        if valid:
            token = "demo_" + secrets.token_urlsafe(32)
            db.execute("UPDATE access.demo_accounts SET failures = 0 WHERE username = %s", (username,))
            db.execute("DELETE FROM access.demo_sessions WHERE expires_at <= now()")
            session = db.execute(
                "INSERT INTO access.demo_sessions VALUES (%s, %s, now() + interval '4 hours') RETURNING expires_at",
                (digest(token), username),
            ).fetchone()
        elif account:
            db.execute("UPDATE access.demo_accounts SET failures = %s, window_start = %s WHERE username = %s",
                       (account["failures"] + 1 if account["recent"] else 1,
                        account["window_start"] if account["recent"] else datetime.now(timezone.utc), username))
    if not valid:
        raise HTTPException(401, "Invalid credentials")
    response.headers["Cache-Control"] = "no-store"
    return {"token": token, "username": username, "expires_at": session["expires_at"]}


def subject(token):
    with connect() as db:
        session = db.execute("SELECT username FROM access.demo_sessions WHERE digest = %s AND expires_at > now()",
                             (digest(token),)).fetchone()
    if not session:
        raise HTTPException(401, "Session expired")
    return "demo:" + session["username"]


@router.post("/logout", status_code=204)
def logout(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if credentials and credentials.credentials.startswith("demo_") and enabled():
        with connect() as db:
            db.execute("DELETE FROM access.demo_sessions WHERE digest = %s", (digest(credentials.credentials),))
    return Response(status_code=204)
