import os
from functools import lru_cache

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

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
    def authorize(subject: str = Depends(identity)) -> str:
        with connect() as db:
            allowed = db.execute(
                "SELECT 1 FROM access.subject_roles JOIN access.role_permissions USING (role) "
                "WHERE subject = %s AND permission = %s", (subject, permission),
            ).fetchone()
        if not allowed:
            raise HTTPException(403, "Permission required")
        return subject
    return authorize
