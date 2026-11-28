import os
import secrets
from functools import lru_cache

import jwt
from typing import Annotated

from fastapi import Depends, Header, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from access import demo
from storage.connection import connect

bearer = HTTPBearer(auto_error=False)


@lru_cache(maxsize=4)
def key_store(url: str):
    return jwt.PyJWKClient(url, timeout=5)


def identity(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> str:
    if not credentials:
        raise HTTPException(401, "Bearer token required", headers={"WWW-Authenticate": "Bearer"})
    issuer = os.getenv("AUTH_ISSUER")
    audience = os.getenv("AUTH_AUDIENCE")
    url = os.getenv("AUTH_JWKS_URL")
    if not all((issuer, audience, url)):
        raise HTTPException(503, "Identity provider is not configured")
    try:
        token = credentials.credentials
        key = key_store(url).get_signing_key_from_jwt(token)
        claims = jwt.decode(token, key.key, algorithms=["EdDSA"], issuer=issuer, audience=audience,
                            options={"require": ["iss", "aud", "sub", "exp"]})
    except jwt.PyJWKClientConnectionError as exc:
        raise HTTPException(503, "Identity provider unavailable") from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(401, "Invalid bearer token", headers={"WWW-Authenticate": "Bearer"}) from exc
    return claims["sub"]


def require(permission: str):
    def authorize(
        credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
        x_review_token: Annotated[str | None, Header()] = None,
    ) -> str:
        # Configuring any identity setting starts the cutover and disables shared access.
        if any(os.getenv(key) for key in ("AUTH_ISSUER", "AUTH_AUDIENCE", "AUTH_JWKS_URL")) or credentials or demo.enabled():
            if demo.enabled() and credentials and credentials.credentials.startswith("demo_"):
                subject = demo.subject(credentials.credentials)
            else:
                subject = identity(credentials)
            with connect() as db:
                allowed = db.execute(
                    "SELECT 1 FROM access.subject_roles JOIN access.role_permissions USING (role) "
                    "WHERE subject = %s AND permission = %s", (subject, permission),
                ).fetchone()
            if not allowed:
                raise HTTPException(403, "Permission required")
            return subject
        shared = os.getenv("REVIEW_TOKEN")
        if shared and x_review_token and secrets.compare_digest(shared.encode(), x_review_token.encode()):
            return "reviewer:shared"
        raise HTTPException(401, "Authentication required")
    return authorize
