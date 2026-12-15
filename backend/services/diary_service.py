"""
Safarnama: a traveller's photo diary that becomes a shareable cinematic reel.

- The reel itself is rendered in the browser (canvas + MediaRecorder); nothing here touches video.
- compose(): Safar writes the titles, per-photo captions and a short travelogue from what the traveller tells it
  (place names, mood, who went). Uses the project LLM (Groq, then Gemini); without one it returns plain captions
  built from the traveller's own words, clearly marked `ai: false`.
- publish(): stores a diary (title, captions, story, look, 4-24 photos) so it can be opened from a link or QR code.
  Supabase table `travel_diaries` + Storage bucket `travel-diaries`; without Supabase, data/travel_diaries.json
  and data/diary_uploads/ (served by /api/v2/diary/photo/...).
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
import secrets
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional

from pydantic import BaseModel, Field, field_validator

logger = logging.getLogger(__name__)

DATA = Path(__file__).resolve().parents[1] / "data"
LOCAL_PATH = DATA / "travel_diaries.json"
UPLOAD_DIR = DATA / "diary_uploads"
TABLE = "travel_diaries"
BUCKET = "travel-diaries"
MIN_PHOTOS, MAX_PHOTOS = 4, 24
MAX_PHOTO_BYTES = 6 * 1024 * 1024
STYLES = ["reel", "film", "polaroid", "gallery"]
RATIOS = ["9:16", "4:5", "1:1", "16:9", "4:3"]
TRACKS = ["raga", "highway", "monsoon", "lofi", "none", "own"]


class Shot(BaseModel):
    caption: str = Field("", max_length=90)
    place: str = Field("", max_length=80)


class DiaryIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=70)
    travellers: str = Field("", max_length=60)
    story: str = Field("", max_length=2400)
    style: str = "reel"
    ratio: str = "9:16"
    track: str = "raga"
    shots: List[Shot] = Field(default_factory=list, max_length=MAX_PHOTOS)

    @field_validator("style")
    @classmethod
    def _style(cls, v):
        return v if v in STYLES else "reel"

    @field_validator("ratio")
    @classmethod
    def _ratio(cls, v):
        return v if v in RATIOS else "9:16"

    @field_validator("track")
    @classmethod
    def _track(cls, v):
        return v if v in TRACKS else "raga"


class DiaryError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def _db():
    try:
        from db.supabase_client import supabase
        return supabase
    except Exception:  # noqa: BLE001
        return None


# ── Safar writes the words ───────────────────────────────────────────────────
_PROMPT = """You are Safar, an Indian travel companion who writes short, warm travel diaries.
The traveller gives you a trip title (maybe empty), who travelled, a mood, a language and an ordered list of
photo labels (usually place names they typed). Return JSON only:
{"title": "<= 6 words, evocative, no emojis",
 "tagline": "<= 12 words",
 "captions": ["one caption per photo label, same order, <= 8 words each, specific to that place"],
 "story": "a 90-140 word first-person-plural travelogue that follows the photos in order",
 "hashtags": ["5 short hashtags without #"]}
Never invent events the labels don't suggest; stay with sights, light, food and feeling. If language is "hinglish",
write captions and story in natural Hinglish (Roman script)."""


def _plain(places: List[str], title: str, travellers: str) -> dict:
    """No LLM available: the traveller's own labels, tidied. Marked ai=False so the page can say so."""
    caps = [re.sub(r"\s+", " ", p).strip()[:60] or f"Frame {i + 1}" for i, p in enumerate(places)]
    uniq = list(dict.fromkeys(c.split(",")[0] for c in caps if c))
    title = title or (f"Days in {uniq[0]}" if uniq else "Our trip")
    who = travellers or "We"
    story = (f"{who} went from {', '.join(uniq[:-1])} to {uniq[-1]}." if len(uniq) > 1 else
             f"{who} spent our days in {uniq[0]}." if uniq else "")
    return {"title": title, "tagline": " · ".join(uniq[:4]), "captions": caps, "story": story,
            "hashtags": [re.sub(r"[^A-Za-z0-9]", "", u)[:24] for u in uniq[:5] if u], "ai": False}


async def compose(places: List[str], title: str = "", travellers: str = "", mood: str = "warm",
                  language: str = "en") -> dict:
    places = [str(p)[:80] for p in places[:MAX_PHOTOS]]
    if not places:
        raise DiaryError("Add at least one photo or place first.")
    try:
        from services.llm_provider import get_llm_provider
        out = await get_llm_provider().generate_json(_PROMPT, {
            "title": title[:70], "travellers": travellers[:60], "mood": mood[:30],
            "language": language if language in ("en", "hinglish", "hi") else "en", "photos": places})
    except Exception as exc:  # noqa: BLE001
        logger.warning("diary compose failed: %s", exc)
        out = None
    if not isinstance(out, dict) or not out.get("captions"):
        return _plain(places, title, travellers)
    caps = [str(c)[:90] for c in out.get("captions", [])][: len(places)]
    caps += [p for p in places[len(caps):]]
    return {"title": str(out.get("title") or title or "Our trip")[:70], "tagline": str(out.get("tagline", ""))[:120],
            "captions": caps, "story": str(out.get("story", ""))[:2400],
            "hashtags": [re.sub(r"[^A-Za-z0-9]", "", str(h))[:24] for h in out.get("hashtags", [])][:6], "ai": True}


# ── storing and sharing ──────────────────────────────────────────────────────
_lock = threading.Lock()


def _read_local() -> List[dict]:
    try:
        return json.loads(LOCAL_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []


def _sniff(data: bytes):
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", "webp"
    return None


def _upload(diary_id: str, i: int, data: bytes, ctype: str, ext: str) -> str:
    name = f"{diary_id}/{i:02d}-{secrets.token_hex(3)}.{ext}"
    db = _db()
    if db is not None:
        try:
            db.storage.from_(BUCKET).upload(name, data, {"content-type": ctype, "upsert": "false"})
            return str(db.storage.from_(BUCKET).get_public_url(name)).rstrip("?")
        except Exception as exc:  # noqa: BLE001
            logger.warning("travel_diaries: storage upload failed (%s); saving locally", exc)
    path = UPLOAD_DIR / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return f"/api/v2/diary/photo/{name}"


def local_photo(path: str) -> Optional[Path]:
    if not re.fullmatch(r"[a-z0-9]{10}/[0-9]{2}-[0-9a-f]{6}\.(jpg|png|webp)", path or ""):
        return None
    p = (UPLOAD_DIR / path).resolve()
    return p if p.is_file() and UPLOAD_DIR.resolve() in p.parents else None


_recent: Dict[str, List[float]] = {}


def _rate_limit(key: str, per_hour: int = 8) -> None:
    now = time.time()
    hits = [t for t in _recent.get(key, []) if now - t < 3600]
    if len(hits) >= per_hour:
        raise DiaryError("Too many diaries from here in the last hour. Please try again later.", 429)
    hits.append(now)
    _recent[key] = hits


def _public(d: dict) -> dict:
    return {k: v for k, v in d.items() if k not in ("owner",)}


async def publish(diary: DiaryIn, photos: List[bytes], owner: str, ip: str) -> dict:
    if not MIN_PHOTOS <= len(photos) <= MAX_PHOTOS:
        raise DiaryError(f"A diary needs {MIN_PHOTOS} to {MAX_PHOTOS} photos.")
    kinds = []
    for i, b in enumerate(photos):
        if len(b) > MAX_PHOTO_BYTES:
            raise DiaryError(f"Photo {i + 1} is larger than 6 MB.")
        k = _sniff(b)
        if not k:
            raise DiaryError(f"Photo {i + 1} isn't a JPEG, PNG or WebP image.")
        kinds.append(k)
    _rate_limit(ip)
    diary_id = secrets.token_hex(5)
    urls = await asyncio.gather(*[asyncio.to_thread(_upload, diary_id, i, b, *k)
                                  for i, (b, k) in enumerate(zip(photos, kinds))])
    shots = [s.model_dump() for s in diary.shots] + [{}] * len(urls)
    row = {
        "id": diary_id, "title": diary.title.strip(), "travellers": diary.travellers.strip(),
        "story": diary.story.strip(), "style": diary.style, "ratio": diary.ratio,
        "track": diary.track if diary.track != "own" else "raga",
        "shots": [{"url": u, "caption": (shots[i] or {}).get("caption", ""), "place": (shots[i] or {}).get("place", "")}
                  for i, u in enumerate(urls)],
        "owner": owner, "views": 0, "created_at": datetime.now(timezone.utc).isoformat(),
    }

    def save():
        db = _db()
        if db is not None:
            try:
                return db.table(TABLE).insert(row).execute().data[0]
            except Exception as exc:  # noqa: BLE001
                logger.warning("travel_diaries: Supabase insert failed (%s); saving locally", exc)
        with _lock:
            rows = _read_local()
            rows.insert(0, row)
            LOCAL_PATH.parent.mkdir(parents=True, exist_ok=True)
            LOCAL_PATH.write_text(json.dumps(rows[:500], ensure_ascii=False, indent=1), encoding="utf-8")
        return row

    return _public(await asyncio.to_thread(save))


async def get(diary_id: str) -> Optional[dict]:
    if not re.fullmatch(r"[a-z0-9]{10}", diary_id or ""):
        return None

    def load():
        db = _db()
        if db is not None:
            try:
                rows = db.table(TABLE).select("*").eq("id", diary_id).limit(1).execute().data
                if rows:
                    return rows[0]
            except Exception as exc:  # noqa: BLE001
                logger.warning("travel_diaries: Supabase read failed (%s)", exc)
        return next((r for r in _read_local() if r.get("id") == diary_id), None)

    d = await asyncio.to_thread(load)
    return _public(d) if d else None


async def mine(owner: str, limit: int = 12) -> List[dict]:
    def load():
        db = _db()
        if db is not None:
            try:
                return (db.table(TABLE).select("id,title,travellers,style,ratio,shots,created_at").eq("owner", owner)
                        .order("created_at", desc=True).limit(limit).execute().data or [])
            except Exception as exc:  # noqa: BLE001
                logger.warning("travel_diaries: Supabase read failed (%s)", exc)
        return [r for r in _read_local() if r.get("owner") == owner][:limit]

    return [_public(r) for r in await asyncio.to_thread(load)]
