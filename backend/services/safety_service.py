"""
Tourist safety: community safety reviews + a safety brief for any place or GPS point.

- Reviews: travellers rate how safe a place felt (overall, for women, touts/scams, after dark) and leave tips.
  Stored in Supabase `safety_reviews` (see db/setup_all.sql); without Supabase, in data/safety_reviews.json.
- Scores are only ever averages of these real reviews plus the safety ratings in hidden gems travellers shared.
  With fewer than MIN_REVIEWS for a place we say "not enough reviews yet" rather than invent a number.
- Brief: national helplines, the nearest police / hospitals / pharmacies (OpenStreetMap), Wikivoyage "Stay safe"
  notes, and the community summary. Used by /safety, the chat and the voice agent.
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
import threading
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional

from pydantic import BaseModel, Field, field_validator

from services import gems_service

logger = logging.getLogger(__name__)

TABLE = "safety_reviews"
LOCAL_PATH = Path(__file__).resolve().parents[1] / "data" / "safety_reviews.json"
CACHE_S = 60
MIN_REVIEWS = 2

NATIONAL_NUMBERS: List[dict] = [
    {"number": "112", "name": "All emergencies", "detail": "Police, fire and ambulance (ERSS), works on any phone, any network"},
    {"number": "1363", "name": "Tourist helpline", "detail": "Ministry of Tourism, 24x7, in 12 languages (also 1800-11-1363)"},
    {"number": "181", "name": "Women helpline", "detail": "Ministry of Women & Child Development, 24x7"},
    {"number": "1091", "name": "Women in distress (police)", "detail": "Police women's helpline"},
    {"number": "108", "name": "Ambulance", "detail": "Free emergency ambulance"},
    {"number": "100", "name": "Police", "detail": "Police control room"},
    {"number": "101", "name": "Fire", "detail": "Fire brigade"},
    {"number": "139", "name": "Rail Madad", "detail": "Help on trains and at stations"},
    {"number": "1033", "name": "Highway emergency", "detail": "Accidents on national highways (NHAI)"},
    {"number": "1930", "name": "Cyber fraud", "detail": "Report UPI / online money fraud fast"},
    {"number": "1098", "name": "Childline", "detail": "Children in need of help"},
    {"number": "1070", "name": "Disaster control", "detail": "State emergency operations (floods, landslides)"},
]

SCAMS = ["none", "minor", "yes"]
NIGHT = ["fine", "careful", "avoid"]


class ReviewIn(BaseModel):
    place: str = Field(..., min_length=2, max_length=90)
    state: str = Field("", max_length=60)
    lat: Optional[float] = Field(None, ge=6.0, le=37.5)
    lon: Optional[float] = Field(None, ge=68.0, le=97.5)
    rating: int = Field(..., ge=1, le=5)
    women_safety: Optional[int] = Field(None, ge=1, le=5)
    scams: str = "none"
    after_dark: str = "careful"
    tips: str = Field(..., min_length=15, max_length=1000)
    author: str = Field("", max_length=40)

    @field_validator("scams")
    @classmethod
    def _scams(cls, v):
        if v not in SCAMS:
            raise ValueError(f"must be one of {SCAMS}")
        return v

    @field_validator("after_dark")
    @classmethod
    def _night(cls, v):
        if v not in NIGHT:
            raise ValueError(f"must be one of {NIGHT}")
        return v


class SafetyError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def _db():
    try:
        from db.supabase_client import supabase
        return supabase
    except Exception:  # noqa: BLE001
        return None


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


_lock = threading.Lock()
_cache: Dict[str, object] = {"t": 0.0, "rows": []}


def _read_local() -> List[dict]:
    try:
        return json.loads(LOCAL_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []


def _fetch() -> List[dict]:
    db = _db()
    if db is not None:
        try:
            return (db.table(TABLE).select("*").eq("status", "published")
                    .order("created_at", desc=True).limit(2000).execute().data or [])
        except Exception as exc:  # noqa: BLE001
            logger.warning("safety_reviews: Supabase read failed (%s); using the local file", exc)
    return [r for r in _read_local() if r.get("status", "published") == "published"]


async def all_reviews(force: bool = False) -> List[dict]:
    if force or time.time() - float(_cache["t"]) > CACHE_S:
        _cache["rows"], _cache["t"] = await asyncio.to_thread(_fetch), time.time()
    return [{k: v for k, v in r.items() if k not in ("owner", "status", "report_count")} for r in _cache["rows"]]  # type: ignore[union-attr]


def _matches(r: dict, place: Optional[str], state: Optional[str]) -> bool:
    if place:
        p = _norm(place)
        name = _norm(r.get("place", ""))
        if p and (p == name or p in name or name in p):
            return True
    if state:
        return _norm(state) == _norm(r.get("state", ""))
    return not place


def _avg(xs) -> Optional[float]:
    xs = [x for x in xs if isinstance(x, (int, float))]
    return round(sum(xs) / len(xs), 1) if xs else None


async def summary(place: Optional[str] = None, state: Optional[str] = None, limit: int = 20) -> dict:
    """Averages from real reviews (and hidden gems' safety ratings in the same state), plus the latest reviews."""
    reviews = [r for r in await all_reviews() if _matches(r, place, state)]
    gems = [g for g in await gems_service.all_gems()
            if (state and _norm(g.get("state", "")) == _norm(state)) or (place and _norm(place) in _norm(g["name"]))]
    gem_ratings = [(g.get("safety") or {}).get("rating") for g in gems]
    n = len(reviews)
    out = {
        "place": place, "state": state, "count": n, "gem_count": len(gems),
        "enough": n + len([x for x in gem_ratings if x]) >= MIN_REVIEWS,
        "overall": _avg([r.get("rating") for r in reviews] + gem_ratings),
        "women": _avg([r.get("women_safety") for r in reviews]),
        "scams_reported": sum(1 for r in reviews if r.get("scams") in ("minor", "yes")),
        "after_dark_careful": sum(1 for r in reviews if r.get("after_dark") in ("careful", "avoid")),
        "reviews": reviews[:limit],
        "gems": [{"slug": g["slug"], "name": g["name"], "rating": (g.get("safety") or {}).get("rating"),
                  "notes": (g.get("safety") or {}).get("notes")} for g in gems[:6]],
    }
    if not out["enough"]:
        out["overall"] = out["women"] = None
    return out


async def submit(review: ReviewIn, owner: str, ip: str) -> dict:
    _rate_limit(ip)
    row = {
        **review.model_dump(),
        "place": re.sub(r"\s+", " ", review.place).strip(),
        "state": re.sub(r"\s+", " ", review.state).strip(),
        "tips": review.tips.strip(),
        "author": re.sub(r"\s+", " ", review.author).strip() or "A Safar traveller",
        "owner": owner, "status": "published", "report_count": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    def save():
        db = _db()
        if db is not None:
            try:
                return db.table(TABLE).insert(row).execute().data[0]
            except Exception as exc:  # noqa: BLE001
                logger.warning("safety_reviews: Supabase insert failed (%s); saving locally", exc)
        with _lock:
            rows = _read_local()
            rows.insert(0, {**row, "id": f"local-{int(time.time() * 1000)}"})
            LOCAL_PATH.parent.mkdir(parents=True, exist_ok=True)
            LOCAL_PATH.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
            return rows[0]

    saved = await asyncio.to_thread(save)
    _cache["t"] = 0.0
    return {k: v for k, v in saved.items() if k not in ("owner", "status", "report_count")}


_recent: Dict[str, List[float]] = {}


def _rate_limit(key: str, per_hour: int = 10) -> None:
    now = time.time()
    hits = [t for t in _recent.get(key, []) if now - t < 3600]
    if len(hits) >= per_hour:
        raise SafetyError("Too many reviews from here in the last hour. Please try again later.", 429)
    hits.append(now)
    _recent[key] = hits


async def brief(place: Optional[str] = None, lat: Optional[float] = None, lon: Optional[float] = None) -> dict:
    """Everything the safety page and the agents need for one place or GPS point."""
    from services.providers import safety as safety_provider
    from services.providers.geo import geocode

    loc = None
    if lat is None or lon is None:
        loc = await geocode(place or "")
        lat, lon = loc.lat, loc.lon
    state = loc.state if loc else None
    label = place or (loc.name if loc else f"{lat:.4f}, {lon:.4f}")
    data = await safety_provider.safety_brief(lat, lon, label if place else "")
    data["emergency_numbers"] = NATIONAL_NUMBERS
    data["center"] = {"lat": lat, "lon": lon, "name": label, "state": state}
    data["community"] = await summary(place=place, state=state, limit=6)
    return data
