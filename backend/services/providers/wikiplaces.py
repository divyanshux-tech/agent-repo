"""
Famous places near a point, from Wikipedia's geosearch (free, no key, CC BY-SA text).

Every result has a Wikipedia article, so it is notable by definition; we rank by
recent page views (how famous) and keep only what the category asks for, using the
short description ("mausoleum in Lucknow, India", "Hindu temple in Varanasi").
Fast and reliable where a 25 km Overpass query times out.
"""
from __future__ import annotations

import re
from typing import List, Optional

from services.providers.base import ProviderUnavailable, cached, fetch_json, norm

API = "https://en.wikipedia.org/w/api.php"
ATTRIBUTION = "Places from Wikipedia (CC BY-SA)"
TTL = 7 * 24 * 3600

_HERITAGE = r"mausoleum|monument|fort|palace|tomb|gate|imambara|imambada|ruin|archaeolog|memorial|stepwell|baoli|" \
            r"historic|heritage|haveli|residency|clock tower|minar|unesco|cenotaph|chhatri|observatory|tower|kothi|baradari"
_RELIGIOUS = r"temple|mandir|mosque|masjid|gurdwara|church|cathedral|shrine|dargah|monastery|gompa|stupa|basilica|ghat"
_NATURE = r"park|garden|zoo|sanctuary|reserve|lake|waterfall|falls|beach|island|hill|valley|river|cave|botanical|biosphere"
PATTERNS = {
    "heritage": _HERITAGE, "monument": _HERITAGE, "unesco": r"unesco|world heritage", "fort": r"fort|qila|durg",
    "palace": r"palace|mahal|kothi|haveli", "temple": r"temple|mandir|shrine|gurdwara|stupa|monastery",
    "religious": _RELIGIOUS, "mosque": r"mosque|masjid|dargah|imambara", "gurdwara": r"gurdwara",
    "church": r"church|cathedral|basilica", "museum": r"museum|gallery|planetarium",
    "beach": r"beach", "island": r"island", "hill_station": r"hill station|hill", "mountain": r"mountain|peak|pass|glacier",
    "trek": r"trek|trail|peak|pass|glacier", "river": r"river|ghat", "lake": r"lake|reservoir|dam|tal\b",
    "waterfall": r"waterfall|falls", "wildlife": r"national park|sanctuary|reserve|zoo|biosphere",
    "park": r"park|garden|lawn|botanical", "cave": r"cave",
}
SIGHTSEEING = "|".join([_HERITAGE, _RELIGIOUS, _NATURE, r"museum|gallery|market|bazaar|bridge"])
# articles that are near sights but are not sights
SKIP = re.compile(r"\b(school|college|university|hospital|station|airport|neighbourhood|neighborhood|locality|suburb|"
                  r"village|constituency|ward|district|company|hotel|road|street|office|court|stadium|cinema|"
                  r"railway|metro|bank|club|newspaper|tehsil|block)\b", re.I)


def pattern_for(category: Optional[str]) -> str:
    c = norm(category or "").replace(" ", "_").rstrip("s")
    if c in PATTERNS:
        return PATTERNS[c]
    for key, rx in PATTERNS.items():
        if key in c or (c and c in key):
            return rx
    return SIGHTSEEING


async def _around(lat: float, lon: float, radius_m: int) -> List[dict]:
    async def load():
        data = await fetch_json(API, params={
            "action": "query", "format": "json", "formatversion": 2, "generator": "geosearch",
            "ggscoord": f"{lat}|{lon}", "ggsradius": radius_m, "ggslimit": 100,
            "prop": "description|pageimages|coordinates|pageviews", "piprop": "thumbnail", "pithumbsize": 480,
            "pvipdays": 30,
        }, provider="wikipedia", timeout=12.0)
        pages = (data.get("query") or {}).get("pages") or []
        out = []
        for p in pages:
            coords = (p.get("coordinates") or [{}])[0]
            if coords.get("lat") is None:
                continue
            views = sum(v or 0 for v in (p.get("pageviews") or {}).values())
            out.append({
                "name": p.get("title"), "description": p.get("description") or "", "lat": coords["lat"],
                "lon": coords["lon"], "views": views, "image": (p.get("thumbnail") or {}).get("source"),
                "wiki": f"https://en.wikipedia.org/wiki/{(p.get('title') or '').replace(' ', '_')}",
            })
        return out
    return await cached(f"wikiplaces:{round(lat, 3)}:{round(lon, 3)}:{radius_m}", TTL, load)


async def famous_near(lat: float, lon: float, category: Optional[str] = None, radius_km: float = 10,
                      limit: int = 15) -> List[dict]:
    """Notable places of one kind near a point, most famous first. [] if Wikipedia is unreachable."""
    try:
        pages = await _around(lat, lon, int(max(1, min(radius_km, 10)) * 1000))
    except ProviderUnavailable:
        return []
    want = re.compile(pattern_for(category), re.I)
    hits = []
    for p in pages:
        text = f"{p['name']} {p['description']}"
        if SKIP.search(p["description"]) or not want.search(text):
            continue
        hits.append(p)
    hits.sort(key=lambda p: -p["views"])
    return hits[:limit]


# ── landmarks with big photos, for the immersive viewer ─────────────────────
# A landmark's lead image on Wikipedia is a freely licensed photo of that landmark (pilicense=free),
# which makes it the most reliable "what does this place look like" picture there is.
BIG_PHOTO_PX = 2048
# whole words only: "map" must not drop Mapusa, nor "seal" Sealdah
_NOT_A_PHOTO = re.compile(r"(?<![a-z])(maps?|locator|logo|flag|seal|emblem|coat[_ ]of[_ ]arms|diagram|plan|svg|"
                          r"signature|collage|montage|banner|icon|chart|stamp|coin)(?![a-z])", re.I)
_IN_INDIA = (6.0, 37.6, 68.0, 97.5)  # south, north, west, east


def not_a_sight(description: str) -> bool:
    """SKIP, except that a "hill station" is a destination, not a railway station."""
    return bool(SKIP.search(re.sub(r"hill station", "hills", description or "", flags=re.I)))


def _in_india(lat: float, lon: float) -> bool:
    s, n, w, e = _IN_INDIA
    return s <= lat <= n and w <= lon <= e


def _landmark(p: dict) -> Optional[dict]:
    """A Wikipedia page as a landmark with a big photo, or None if it has no usable photo or place."""
    coords = (p.get("coordinates") or [{}])[0]
    thumb = p.get("thumbnail") or {}
    image_file = p.get("pageimage") or ""
    if coords.get("lat") is None or not thumb.get("source") or _NOT_A_PHOTO.search(image_file):
        return None
    if not _in_india(coords["lat"], coords["lon"]):
        return None
    w, h = thumb.get("width") or 0, thumb.get("height") or 0
    if w < 640 or h < 360:  # too small to fill a screen
        return None
    title = p.get("title") or ""
    return {
        "name": title, "description": p.get("description") or "",
        "extract": re.sub(r"\s+", " ", (p.get("extract") or "")).strip()[:600],
        "lat": coords["lat"], "lon": coords["lon"],
        "views": sum(v or 0 for v in (p.get("pageviews") or {}).values()),
        "image": thumb["source"], "image_w": w, "image_h": h, "image_file": image_file,
        "index": p.get("index", 999),
        "wiki": f"https://en.wikipedia.org/wiki/{title.replace(' ', '_')}",
    }


async def _landmark_query(params: dict) -> List[dict]:
    data = await fetch_json(API, params={
        "action": "query", "format": "json", "formatversion": 2,
        "prop": "description|pageimages|coordinates|pageviews|extracts",
        "piprop": "thumbnail|name", "pithumbsize": BIG_PHOTO_PX, "pilicense": "free",
        "pvipdays": 30, "exintro": 1, "explaintext": 1, "exsentences": 3, "exlimit": 20,
        **params,
    }, provider="wikipedia", timeout=12.0)
    pages = (data.get("query") or {}).get("pages") or []
    return [m for m in (_landmark(p) for p in pages) if m]


async def search_landmarks(query: str, limit: int = 20) -> List[dict]:
    """Wikipedia pages matching a free-text query ("Rohtas Sasaram"), with a place and a big photo,
    in search-relevance order. [] if Wikipedia is unreachable."""
    q = (query or "").strip()
    if not q:
        return []

    async def load():
        hits = await _landmark_query({"generator": "search", "gsrsearch": q, "gsrlimit": limit, "gsrnamespace": 0})
        hits.sort(key=lambda m: m["index"])
        return hits

    try:
        return await cached(f"wikilandmarks:q:{norm(q)}:{limit}", TTL, load)
    except ProviderUnavailable:
        return []


async def landmarks_near(lat: float, lon: float, radius_km: float = 10, limit: int = 12) -> List[dict]:
    """Sights (heritage, religious, nature, museums) within radius_km, with big photos, most famous first."""
    async def load():
        return await _landmark_query({"generator": "geosearch", "ggscoord": f"{lat}|{lon}",
                                      "ggsradius": int(max(1, min(radius_km, 10)) * 1000), "ggslimit": 60})

    try:
        pages = await cached(f"wikilandmarks:near:{round(lat, 3)}:{round(lon, 3)}:{radius_km}", TTL, load)
    except ProviderUnavailable:
        return []
    want = re.compile(SIGHTSEEING, re.I)
    hits = [p for p in pages if not not_a_sight(p["description"]) and want.search(f"{p['name']} {p['description']}")]
    hits.sort(key=lambda p: -p["views"])
    return hits[:limit]
