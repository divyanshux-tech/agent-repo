"""
Who is calling: a signed-in Clerk user, or a guest known only by a device id and IP.

Clerk session tokens are RS256 JWTs. We verify them locally against the instance's public keys
(JWKS, cached for an hour), so no secret is needed to check a login:
  - CLERK_JWKS_URL if set, otherwise derived from CLERK_PUBLISHABLE_KEY
    (pk_test_<base64 of "<frontend-api-domain>$">  →  https://<domain>/.well-known/jwks.json)
  - the token's `azp` (the page that asked for it) must be one of ALLOWED_ORIGINS, as Clerk advises.

A guest gets a random device id from the browser (X-Device-Id). It is only used to count free
sessions and to hand their guest threads over when they sign in, never as proof of identity.
"""
from __future__ import annotations

import asyncio
import base64
import logging
import os
import re
from dataclasses import dataclass
from typing import Optional

logger = logging.getLogger(__name__)

_DEVICE_RE = re.compile(r"^[A-Za-z0-9-]{8,64}$")
_jwk_client = None


def _jwks_url() -> Optional[str]:
    explicit = os.environ.get("CLERK_JWKS_URL")
    if explicit:
        return explicit
    pk = os.environ.get("CLERK_PUBLISHABLE_KEY") or ""
    parts = pk.split("_", 2)
    if len(parts) != 3 or parts[0] != "pk":
        return None
    try:
        encoded = parts[2]
        domain = base64.b64decode(encoded + "=" * (-len(encoded) % 4)).decode().rstrip("$")
    except (ValueError, UnicodeDecodeError):
        return None
    if not re.fullmatch(r"[a-z0-9.-]+", domain):
        return None
    return f"https://{domain}/.well-known/jwks.json"


def clerk_configured() -> bool:
    return _jwks_url() is not None


def _allowed_parties() -> list[str]:
    return [o.strip().rstrip("/") for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]


def _azp_ok(azp: Optional[str]) -> bool:
    if not azp:
        return True
    allowed = _allowed_parties()
    if not allowed or "*" in allowed:
        return True
    azp = azp.rstrip("/")
    return azp in allowed or azp.startswith(("http://localhost", "http://127.0.0.1"))


def _verify_sync(token: str) -> Optional[dict]:
    import jwt
    from jwt import PyJWKClient

    global _jwk_client
    url = _jwks_url()
    if not url:
        return None
    if _jwk_client is None or _jwk_client.uri != url:
        _jwk_client = PyJWKClient(url, cache_keys=True, lifespan=3600)
    key = _jwk_client.get_signing_key_from_jwt(token).key
    claims = jwt.decode(token, key, algorithms=["RS256"], leeway=10,
                        options={"require": ["exp", "iat", "sub"], "verify_aud": False})
    return claims if _azp_ok(claims.get("azp")) else None


async def verify_token(token: Optional[str]) -> Optional[str]:
    """The Clerk user id for a valid session token, else None (expired, forged, or Clerk not configured)."""
    if not token or token.count(".") != 2 or len(token) > 8192:
        return None
    if not clerk_configured():
        logger.warning("A login token arrived but Clerk is not configured (set CLERK_PUBLISHABLE_KEY).")
        return None
    try:
        claims = await asyncio.to_thread(_verify_sync, token)
    except Exception as exc:  # bad signature, expired, JWKS unreachable
        logger.info("Clerk token rejected: %s", type(exc).__name__)
        return None
    return str(claims["sub"]) if claims else None


@dataclass
class Identity:
    user_id: Optional[str]   # Clerk user id when signed in
    device: str              # browser's random device id (guests)
    ip: str

    @property
    def signed_in(self) -> bool:
        return bool(self.user_id)

    @property
    def owner(self) -> str:
        """The key history is stored under."""
        return self.user_id or f"guest:{self.device}"


def client_ip(headers, fallback: Optional[str]) -> str:
    forwarded = (headers.get("x-forwarded-for") or "").split(",")[0].strip()
    return (forwarded or fallback or "unknown")[:64]


def bearer(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    return value.split(" ", 1)[1].strip() if value.lower().startswith("bearer ") else value.strip()


async def identify(token: Optional[str], device: Optional[str], ip: str) -> Identity:
    user = await verify_token(bearer(token))
    dev = device if device and _DEVICE_RE.fullmatch(device) else f"ip-{re.sub(r'[^0-9a-fA-F.:]', '', ip)[:40]}"
    return Identity(user_id=user, device=dev, ip=ip)


async def get_current_user(token: Optional[str] = None) -> str:
    """Legacy voice route: the user id for a token, or 'anonymous_user'."""
    return await verify_token(bearer(token)) or "anonymous_user"
