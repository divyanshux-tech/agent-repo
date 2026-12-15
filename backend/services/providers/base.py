"""
Shared plumbing for every external data provider.

Rules (see docs/ARCHITECTURE.md §3.5):
  * one pooled httpx client, hard timeout
  * TTL cache keyed by normalised arguments — free quotas are tiny
  * per-provider rate limiting (Nominatim asks for 1 req/s)
  * failures raise ProviderUnavailable so the tool layer can fall back
  * every result carries an attribution string for licensed data
"""
from __future__ import annotations

import asyncio
import os
import time
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, Dict, Optional

import httpx

USER_AGENT = os.environ.get(
    "NOMINATIM_USER_AGENT",
    "SafarTravel/1.0 (+https://github.com/divyanshux-tech/agent-repo)",
)
DEFAULT_TIMEOUT = httpx.Timeout(8.0, connect=4.0)


class ProviderUnavailable(Exception):
    """A provider could not answer (network, quota, bad data). Try the next one."""


@dataclass
class ToolResult:
    """What every tool returns, for both the chat agent and the live voice agent.

    data        structured payload for the model and the UI
    speak       one short spoken-style summary (voice reads this)
    ui_event    SHOW_* event name the frontend renders, or None
    attribution licence credit that must be shown with the data
    """
    data: Any
    speak: str = ""
    ui_event: Optional[str] = None
    attribution: list[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "data": self.data,
            "speak": self.speak,
            "ui_event": self.ui_event,
            "attribution": self.attribution,
        }


# ── HTTP ──────────────────────────────────────────────────────────────────────
_client: Optional[httpx.AsyncClient] = None


def get_client() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(
            timeout=DEFAULT_TIMEOUT,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
            follow_redirects=True,
        )
    return _client


async def fetch_json(
    url: str,
    *,
    params: Optional[Dict[str, Any]] = None,
    data: Optional[Dict[str, Any]] = None,
    method: str = "GET",
    headers: Optional[Dict[str, str]] = None,
    provider: str = "provider",
    timeout: Optional[float] = None,
    json_body: Any = None,
) -> Any:
    """GET/POST and decode JSON, turning every failure into ProviderUnavailable.
    POST sends `data` as a form, or `json_body` as JSON."""
    try:
        client = get_client()
        if method == "POST":
            if json_body is not None:
                res = await client.post(url, params=params, json=json_body, headers=headers,
                                        timeout=timeout or DEFAULT_TIMEOUT)
            else:
                res = await client.post(url, params=params, data=data, headers=headers, timeout=timeout or DEFAULT_TIMEOUT)
        else:
            res = await client.get(url, params=params, headers=headers, timeout=timeout or DEFAULT_TIMEOUT)
        if res.status_code == 429:
            raise ProviderUnavailable(f"{provider}: rate limited")
        res.raise_for_status()
        return res.json()
    except ProviderUnavailable:
        raise
    except (httpx.HTTPError, ValueError) as exc:
        raise ProviderUnavailable(f"{provider}: {exc.__class__.__name__}: {exc}") from exc


# ── Cache ─────────────────────────────────────────────────────────────────────
class TTLCache:
    def __init__(self, maxsize: int = 512):
        self._data: Dict[str, tuple[float, Any]] = {}
        self._maxsize = maxsize

    def get(self, key: str) -> Any:
        hit = self._data.get(key)
        if hit and hit[0] > time.monotonic():
            return hit[1]
        self._data.pop(key, None)
        return None

    def set(self, key: str, value: Any, ttl: float) -> None:
        if len(self._data) >= self._maxsize:
            # drop the entry closest to expiry
            oldest = min(self._data, key=lambda k: self._data[k][0])
            self._data.pop(oldest, None)
        self._data[key] = (time.monotonic() + ttl, value)

    def clear(self) -> None:
        self._data.clear()


cache = TTLCache()


async def cached(key: str, ttl: float, load: Callable[[], Awaitable[Any]]) -> Any:
    """Return a cached value or load, store and return it. Failures are not cached."""
    hit = cache.get(key)
    if hit is not None:
        return hit
    value = await load()
    cache.set(key, value, ttl)
    return value


# ── Rate limiting ─────────────────────────────────────────────────────────────
class MinInterval:
    """Allow at most one call per `interval` seconds (process-wide)."""

    def __init__(self, interval: float):
        self.interval = interval
        self._last = 0.0
        self._lock = asyncio.Lock()

    async def wait(self) -> None:
        async with self._lock:
            delay = self._last + self.interval - time.monotonic()
            if delay > 0:
                await asyncio.sleep(delay)
            self._last = time.monotonic()


def norm(text: str) -> str:
    return " ".join((text or "").lower().split())
