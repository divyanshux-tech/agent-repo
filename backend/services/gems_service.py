"""
Hidden gems shared by travellers: the heart of Safar's "local tourism" idea.

A traveller submits a place with its live location, 3-4 photos, a description and review, a safety
rating with standard checks (solo women, after dark, network, nearest hospital, road, permits) and
local insights. It is published at once, labelled "shared by a traveller", and shows up:
  * on /hidden-gems and its own page /hidden-gems/<slug>
  * on Things-to-do destination pages within ~150 km
  * to the chat and voice agents (tools hidden_gems / hidden_gem_details read from here)

Storage: Supabase table `hidden_gems` + public storage bucket `hidden-gems` (see db/setup_all.sql).
Without Supabase (local dev) it falls back to data/community_gems.json and data/gem_uploads/.
A starter set of hand-written gems (data/community_gems_seed.json) is always included.
"""
from __future__ import annotations

import asyncio
import json
import logging
import math
import re
import secrets
import threading
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional

from pydantic import BaseModel, Field, field_validator

logger = logging.getLogger(__name__)

DATA = Path(__file__).resolve().parents[1] / "data"
SEED_PATH = DATA / "community_gems_seed.json"
LOCAL_PATH = DATA / "community_gems.json"
UPLOAD_DIR = DATA / "gem_uploads"
TABLE = "hidden_gems"
BUCKET = "hidden-gems"
CACHE_S = 60

CATEGORIES = ["valley", "mountain", "lake", "river", "waterfall", "beach", "island", "forest", "nature", "village",
              "heritage", "temple", "trek", "canyon", "cave", "wildlife", "food", "other"]
IMPORTED_PATH = DATA / "safarx_gems.json"  # optional catalogue made by scripts/import_safarx_gems.py
LEVELS = {
    "solo_women": ["good", "ok_with_care", "avoid"],
    "after_dark": ["fine", "stay_in"],
    "network": ["good", "patchy", "none"],
    "road": ["paved", "rough", "trek"],
}
MAX_PHOTO_BYTES = 8 * 1024 * 1024
MIN_PHOTOS, MAX_PHOTOS = 3, 4

# ── input model ──────────────────────────────────────────────────────────────
_clean = lambda s: re.sub(r"\s+", " ", (s or "")).strip()  # noqa: E731


class ThingToDo(BaseModel):
    title: str = Field(..., min_length=2, max_length=80)
    note: str = Field("", max_length=240)


class Review(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    text: str = Field(..., min_length=20, max_length=1200)
    visited: str = Field("", max_length=40)


class Standards(BaseModel):
    solo_women: str = "ok_with_care"
    after_dark: str = "stay_in"
    network: str = "patchy"
    medical_km: Optional[float] = Field(None, ge=0, le=500)
    road: str = "paved"
    family: bool = True
    permit: Optional[str] = Field(None, max_length=200)

    @field_validator("solo_women", "after_dark", "network", "road")
    @classmethod
    def _level(cls, v, info):
        allowed = LEVELS[info.field_name]
        if v not in allowed:
            raise ValueError(f"must be one of {allowed}")
        return v


class Safety(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    standards: Standards = Standards()
    notes: str = Field("", max_length=800)


class GemIn(BaseModel):
    name: str = Field(..., min_length=3, max_length=90)
    state: str = Field(..., min_length=2, max_length=60)
    district: str = Field("", max_length=60)
    nearest_town: str = Field("", max_length=60)
    lat: float = Field(..., ge=6.0, le=37.5)     # India's bounding box
    lon: float = Field(..., ge=68.0, le=97.5)
    category: str = "other"
    tagline: str = Field("", max_length=120)
    description: str = Field(..., min_length=60, max_length=2500)
    how_to_reach: str = Field("", max_length=800)
    best_months: List[int] = Field(default_factory=list)
    things_to_do: List[ThingToDo] = Field(default_factory=list, max_length=8)
    local_insights: List[str] = Field(default_factory=list, max_length=8)
    review: Review
    safety: Safety
    submitted_by: str = Field("", max_length=40)

    @field_validator("category")
    @classmethod
    def _cat(cls, v):
        return v if v in CATEGORIES else "other"

    @field_validator("best_months")
    @classmethod
    def _months(cls, v):
        return sorted({m for m in v if 1 <= int(m) <= 12})

    @field_validator("local_insights")
    @classmethod
    def _insights(cls, v):
        return [_clean(s)[:300] for s in v if _clean(s)]


class GemError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


# ── storage helpers ──────────────────────────────────────────────────────────
def _db():
    try:
        from db.supabase_client import supabase
        return supabase
    except Exception:  # noqa: BLE001
        return None


_lock = threading.Lock()
_cache: Dict[str, object] = {"t": 0.0, "rows": []}
_seed: Optional[List[dict]] = None


def _load_seed() -> List[dict]:
    global _seed
    if _seed is None:
        try:
            _seed = json.loads(SEED_PATH.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            logger.warning("hidden gems seed file missing or invalid: %s", SEED_PATH)
            _seed = []
        try:  # the larger imported catalogue, when present; hand-written entries win on the same slug
            have = {g["slug"] for g in _seed}
            _seed += [g for g in json.loads(IMPORTED_PATH.read_text(encoding="utf-8")) if g.get("slug") not in have]
        except (OSError, ValueError):
            pass
        for g in _seed:
            g.setdefault("source", "curated")
            g.setdefault("helpful_count", 0)
            g.setdefault("created_at", "2026-12-01T00:00:00+00:00")
    return _seed


def _read_local() -> List[dict]:
    try:
        return json.loads(LOCAL_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []


def _write_local(rows: List[dict]) -> None:
    LOCAL_PATH.parent.mkdir(parents=True, exist_ok=True)
    LOCAL_PATH.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")


def _fetch_community() -> List[dict]:
    db = _db()
    if db is not None:
        try:
            return (db.table(TABLE).select("*").eq("status", "published")
                    .order("created_at", desc=True).limit(1000).execute().data or [])
        except Exception as exc:  # noqa: BLE001  table not created yet, network...
            logger.warning("hidden_gems: Supabase read failed (%s); using the local file", exc)
    return [r for r in _read_local() if r.get("status", "published") == "published"]


def _public(g: dict) -> dict:
    out = {k: v for k, v in g.items() if k not in ("owner", "report_count", "status")}
    out["source"] = g.get("source") or "community"
    out["photos"] = g.get("photos") or []
    return out


async def all_gems(force: bool = False) -> List[dict]:
    """Traveller gems (newest first), then the starter set. Cached for a minute."""
    if force or time.time() - float(_cache["t"]) > CACHE_S:
        rows = await asyncio.to_thread(_fetch_community)
        _cache["rows"], _cache["t"] = rows, time.time()
    seen, out = set(), []
    for g in list(_cache["rows"]) + _load_seed():  # type: ignore[arg-type]
        if g.get("slug") and g["slug"] not in seen:
            seen.add(g["slug"])
            out.append(_public(g))
    return out


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def slugify(s: str) -> str:
    return _norm(s).replace(" ", "-")[:70] or "gem"


def km(lat1, lon1, lat2, lon2) -> float:
    p = math.pi / 180
    a = (math.sin((lat2 - lat1) * p / 2) ** 2
         + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lon2 - lon1) * p / 2) ** 2)
    return 12742 * math.asin(math.sqrt(min(1.0, a)))


# ── reading ──────────────────────────────────────────────────────────────────
async def list_gems(state: Optional[str] = None, q: Optional[str] = None, category: Optional[str] = None,
                    lat: Optional[float] = None, lon: Optional[float] = None, radius_km: float = 150,
                    limit: int = 60) -> List[dict]:
    gems = await all_gems()
    if state:
        s = _norm(state)
        gems = [g for g in gems if _norm(g.get("state", "")) == s]
    if category:
        gems = [g for g in gems if g.get("category") == category]
    if q:
        words = _norm(q).split()
        def hay(g):
            return _norm(" ".join([g.get("name", ""), g.get("state", ""), g.get("district") or "",
                                   g.get("nearest_town") or "", g.get("tagline") or "", g.get("category", "")]))
        gems = [g for g in gems if all(w in hay(g) for w in words)]
    if lat is not None and lon is not None:
        with_d = [{**g, "distance_km": round(km(lat, lon, g["lat"], g["lon"]))} for g in gems]
        gems = sorted([g for g in with_d if g["distance_km"] <= radius_km], key=lambda g: g["distance_km"])
    return gems[:limit]


async def get_gem(slug: str) -> Optional[dict]:
    return next((g for g in await all_gems() if g["slug"] == slug), None)


async def near(lat: float, lon: float, state: Optional[str] = None, radius_km: float = 200,
               limit: int = 6) -> List[dict]:
    """Gems within a radius, or anywhere in the same state, nearest first, traveller-shared ones first on ties."""
    s = _norm(state) if state else None
    hits = []
    for g in await all_gems():
        d = km(lat, lon, g["lat"], g["lon"])
        if d <= radius_km or (s and s == _norm(g.get("state", ""))):
            hits.append({**g, "distance_km": round(d)})
    hits.sort(key=lambda g: (g["distance_km"], g["source"] != "community"))
    return hits[:limit]


async def find(text: str) -> Optional[dict]:
    """The gem a user is asking about by name ("Gandikota", "that Ziro valley place")."""
    t = _norm(text)
    if not t:
        return None
    best, score = None, 0.0
    for g in await all_gems():
        name = _norm(g["name"])
        main = _norm(g["name"].split(",")[0])
        if t == name or t == main:
            return g
        if main and (main in t or t in name):
            s = 0.9
        else:
            a, b = set(t.split()), set(name.split())
            s = len(a & b) / max(1, len(b))
        if s > score:
            best, score = g, s
    return best if score >= 0.6 else None


# ── writing ──────────────────────────────────────────────────────────────────
_IMAGE_SIGS = ((b"\xff\xd8\xff", "image/jpeg", "jpg"), (b"\x89PNG\r\n\x1a\n", "image/png", "png"))


def _sniff(data: bytes):
    for sig, ctype, ext in _IMAGE_SIGS:
        if data.startswith(sig):
            return ctype, ext
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", "webp"
    return None


def _upload(slug: str, i: int, data: bytes, ctype: str, ext: str) -> str:
    name = f"{slug}/{int(time.time())}-{i}-{secrets.token_hex(3)}.{ext}"
    db = _db()
    if db is not None:
        try:
            db.storage.from_(BUCKET).upload(name, data, {"content-type": ctype, "upsert": "false"})
            return str(db.storage.from_(BUCKET).get_public_url(name)).rstrip("?")
        except Exception as exc:  # noqa: BLE001  bucket missing, network...
            logger.warning("hidden_gems: storage upload failed (%s); saving locally", exc)
    path = UPLOAD_DIR / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return f"/api/v2/gems/photo/{name}"


def local_photo(path: str) -> Optional[Path]:
    """A locally stored upload, if the path is safe and exists."""
    if not re.fullmatch(r"[a-z0-9-]+/[0-9]+-[0-9]-[0-9a-f]{6}\.(jpg|png|webp)", path or ""):
        return None
    p = (UPLOAD_DIR / path).resolve()
    return p if p.is_file() and UPLOAD_DIR.resolve() in p.parents else None


_recent: Dict[str, List[float]] = {}


def _rate_limit(key: str, per_hour: int = 6) -> None:
    now = time.time()
    hits = [t for t in _recent.get(key, []) if now - t < 3600]
    if len(hits) >= per_hour:
        raise GemError("You've shared a lot of places in the last hour. Please try again a little later.", 429)
    hits.append(now)
    _recent[key] = hits


async def submit(gem: GemIn, photos: List[bytes], owner: str, ip: str) -> dict:
    _rate_limit(ip)
    if not (MIN_PHOTOS <= len(photos) <= MAX_PHOTOS):
        raise GemError(f"Please add {MIN_PHOTOS} to {MAX_PHOTOS} photos of the place.")
    typed = []
    for data in photos:
        if len(data) > MAX_PHOTO_BYTES:
            raise GemError("Each photo must be under 8 MB.")
        kind = _sniff(data)
        if not kind:
            raise GemError("Photos must be JPEG, PNG or WebP images.")
        typed.append((data, *kind))

    existing = {g["slug"] for g in await all_gems(force=True)}
    base = slugify(f"{gem.name} {gem.nearest_town or gem.district or gem.state}")
    slug = base if base not in existing else f"{base}-{secrets.token_hex(2)}"

    urls = await asyncio.gather(*(asyncio.to_thread(_upload, slug, i, d, c, e) for i, (d, c, e) in enumerate(typed)))
    by = _clean(gem.submitted_by) or "A Safar traveller"
    row = {
        **gem.model_dump(exclude={"submitted_by"}),
        "slug": slug,
        "name": _clean(gem.name), "state": _clean(gem.state), "tagline": _clean(gem.tagline),
        "description": gem.description.strip(),
        "photos": [{"url": u, "credit": by} for u in urls],
        "submitted_by": by, "owner": owner, "status": "published",
        "helpful_count": 0, "report_count": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    def save():
        db = _db()
        if db is not None:
            try:
                return db.table(TABLE).insert(row).execute().data[0]
            except Exception as exc:  # noqa: BLE001
                logger.warning("hidden_gems: Supabase insert failed (%s); saving locally", exc)
        with _lock:
            rows = _read_local()
            rows.insert(0, row)
            _write_local(rows)
        return row

    saved = await asyncio.to_thread(save)
    _cache["t"] = 0.0  # visible to pages and agents straight away
    return _public({**saved, "source": "community"})


async def bump(slug: str, field: str) -> Optional[int]:
    """+1 to helpful_count or report_count. A gem with 5 reports is hidden until someone reviews it."""
    if field not in ("helpful_count", "report_count"):
        return None

    def run():
        db = _db()
        if db is not None:
            try:
                rows = db.table(TABLE).select(f"id,{field}").eq("slug", slug).limit(1).execute().data
                if rows:
                    value = (rows[0].get(field) or 0) + 1
                    patch = {field: value}
                    if field == "report_count" and value >= 5:
                        patch["status"] = "pending"
                    db.table(TABLE).update(patch).eq("id", rows[0]["id"]).execute()
                    return value
            except Exception as exc:  # noqa: BLE001
                logger.warning("hidden_gems: update failed (%s)", exc)
        with _lock:
            rows = _read_local()
            for r in rows:
                if r.get("slug") == slug:
                    r[field] = (r.get(field) or 0) + 1
                    if field == "report_count" and r[field] >= 5:
                        r["status"] = "pending"
                    _write_local(rows)
                    return r[field]
        return None

    value = await asyncio.to_thread(run)
    _cache["t"] = 0.0
    return value


# ── for the agents ───────────────────────────────────────────────────────────
def brief(g: dict) -> dict:
    """A compact version for tool results (the model reads every byte)."""
    st = (g.get("safety") or {}).get("standards") or {}
    photo = (g.get("photos") or [{}])[0].get("url") if g.get("photos") else None
    return {
        "slug": g["slug"], "name": g["name"], "state": g["state"], "category": g.get("category"),
        "lat": g["lat"], "lon": g["lon"], "distance_km": g.get("distance_km"),
        "why": g.get("tagline") or (g.get("description") or "")[:140],
        "image": photo, "wiki": g.get("wiki"), "source": g.get("source"),
        "submitted_by": g.get("submitted_by"), "rating": (g.get("review") or {}).get("rating"),
        "safety_rating": (g.get("safety") or {}).get("rating"), "permit": st.get("permit"),
        "url": f"/hidden-gems/{g['slug']}",
    }
