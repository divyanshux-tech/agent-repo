"""
Immersive views for any Indian place — free sources only, never invented.

Sources, merged into one list of viewpoints (best first, at most 12):
  0. curated multi-vantage tours      data/vr_tours.json (scripts/import_vr_tours.py) — several labelled
                                      360° views per site plus a story for the guide
  1. verified true-360° images        data/panoramas_verified.json (scripts/build_panorama_index.py)
  2. Mapillary street-level 360°       only when MAPILLARY_TOKEN is set (free account)
  3. Wikimedia Commons true-360°       geotagged within 12 km or named after the place, strict 2:1 check
  4. Wikipedia landmarks               the place asked for and the famous sights around it, each with its
                                      own lead photo, name and description ("Rohtasgarh", "Sher Shah Suri Tomb")
  5. Commons wide / landscape photos   only to fill a short list, geotagged at the place
  None when nothing real exists: say so honestly.

A whole state ("Kerala") is never searched as text on Commons (that returned a dance troupe and a
polytechnic): it gets the state's curated tours and its best-known destinations from Wikipedia.

Each viewpoint says what it is (kind: "360" | "panorama" | "photo") so the UI and the voice agent
never call a flat photo a 360° view, and what it shows (subject, about) so the guide can answer
"is building ke baare mein batao". The top-level fields always describe vantages[0].
"""
from __future__ import annotations

import asyncio
import json
import math
import os
import re
from pathlib import Path
from typing import List, Optional

from services.providers import tours
from services.providers.base import ProviderUnavailable, cached, fetch_json, norm

COMMONS_API = "https://commons.wikimedia.org/w/api.php"
MAPILLARY_API = "https://graph.mapillary.com/images"
PANO_TTL = 7 * 24 * 3600
MIN_WIDTH = 3000
RATIO_TOLERANCE = 0.03
SPHERE_HINT = re.compile(r"360|equirect|spheric|photo ?sphere|panosphere", re.I)
SKIP_HINT = re.compile(r"map|logo|flag|diagram|folio|manuscript|sutra|painting|poster|chart|svg|seal|coat of arms", re.I)
_TAG_RE = re.compile(r"<[^>]+>")
_VERIFIED_PATH = Path(__file__).resolve().parents[2] / "data" / "panoramas_verified.json"


def is_equirectangular(width: int, height: int, text: str) -> bool:
    """A usable 360° image is 2:1, wide enough to look sharp, and says it is 360."""
    if not width or not height:
        return False
    return (
        abs(width / height - 2.0) <= RATIO_TOLERANCE
        and width >= MIN_WIDTH
        and bool(SPHERE_HINT.search(text or ""))
    )


def view_angles(width: int, height: int) -> tuple[int, int]:
    """Horizontal/vertical field covered by a non-360 photo, for a pannable partial view."""
    ratio = width / max(height, 1)
    vaov = 50.0
    haov = ratio * vaov
    if haov > 300:  # never wrap a flat photo all the way round
        haov, vaov = 300.0, 300.0 / ratio
    return round(haov), round(vaov)


def _haversine_km(lat1, lon1, lat2, lon2) -> float:
    p = math.pi / 180
    a = (math.sin((lat2 - lat1) * p / 2) ** 2
         + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lon2 - lon1) * p / 2) ** 2)
    return 12742 * math.asin(math.sqrt(a))


# ── 1. verified index ────────────────────────────────────────────────────────
def _load_verified() -> List[dict]:
    try:
        scenes = json.loads(_VERIFIED_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    # drop re-uploaded "Compressed" duplicates
    return [s for s in scenes if not re.search(r"compress", s["name"], re.I)]


_VERIFIED = _load_verified()


def _verified(place: str, lat: Optional[float], lon: Optional[float]) -> Optional[dict]:
    q = norm(place)
    words = [w for w in re.findall(r"\w{4,}", q)]
    for s in _VERIFIED:
        hay = norm(f"{s['name']} {s.get('category', '')}")
        if q and (q in hay or (words and all(w in hay for w in words))):
            return {**s, "kind": "360", "source": "wikimedia_commons", "haov": 360, "vaov": 180}
    if lat is not None and lon is not None:
        near = [(s, _haversine_km(lat, lon, s["lat"], s["lng"])) for s in _VERIFIED if s.get("lat")]
        near = [x for x in near if x[1] <= 3]
        if near:
            s = min(near, key=lambda x: x[1])[0]
            return {**s, "kind": "360", "source": "wikimedia_commons", "haov": 360, "vaov": 180}
    return None


# ── 2. Mapillary ─────────────────────────────────────────────────────────────
COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"]
MAPILLARY_ATTRIBUTION = "Street-level imagery © Mapillary contributors (CC BY-SA)"


def _direction(lat1, lon1, lat2, lon2) -> str:
    p = math.pi / 180
    y = math.sin((lon2 - lon1) * p) * math.cos(lat2 * p)
    x = math.cos(lat1 * p) * math.sin(lat2 * p) - math.sin(lat1 * p) * math.cos(lat2 * p) * math.cos((lon2 - lon1) * p)
    return COMPASS[round(((math.atan2(y, x) / p + 360) % 360) / 45) % 8]


def mapillary_enabled() -> bool:
    return bool(os.environ.get("MAPILLARY_TOKEN"))


async def _mapillary(lat: float, lon: float, limit: int = 5, box_km: float = 1.0) -> Optional[dict]:
    """Live street-level 360s around a place, spread out so each one is a different spot to stand."""
    token = os.environ.get("MAPILLARY_TOKEN")
    if not token:
        return None
    d = 0.009 * box_km  # ≈ box_km in latitude
    data = await fetch_json(MAPILLARY_API, params={
        "access_token": token, "is_pano": "true", "limit": 80,
        "fields": "id,thumb_2048_url,thumb_1024_url,thumb_256_url,computed_geometry,captured_at",
        "bbox": f"{lon - d},{lat - d},{lon + d},{lat + d}",
    }, provider="mapillary")
    items = []
    for i in data.get("data", []):
        coords = (i.get("computed_geometry") or {}).get("coordinates")
        if i.get("thumb_2048_url") and coords:
            items.append((i, coords[1], coords[0], _haversine_km(lat, lon, coords[1], coords[0])))
    if not items:
        return None
    # nearest first, newest breaking ties; then keep only captures ≥60 m from ones already picked
    items.sort(key=lambda x: (round(x[3], 2), -(x[0].get("captured_at") or 0)))
    picked: list = []
    for it in items:
        if all(_haversine_km(it[1], it[2], p[1], p[2]) >= 0.06 for p in picked):
            picked.append(it)
        if len(picked) >= limit:
            break
    vantages = []
    for i, la, lo, km in picked:
        metres = round(km * 1000)
        vantages.append({
            "label": "Right here" if metres < 40 else f"{metres} m {_direction(lat, lon, la, lo)}",
            "panorama_url": i["thumb_2048_url"], "preview_url": i.get("thumb_256_url") or i["thumb_2048_url"],
            "vision_url": i.get("thumb_1024_url") or i["thumb_2048_url"],
            "attribution": MAPILLARY_ATTRIBUTION, "kind": "360", "haov": 360, "vaov": 180,
            "mapillary_id": str(i["id"]), "lat": la, "lng": lo,
            "file_page": f"https://www.mapillary.com/app/?pKey={i['id']}",
        })
    first, (best, la, lo, _) = vantages[0], picked[0]
    return {**first, "id": f"mapillary:{best['id']}", "source": "mapillary", "name": "Street-level view",
            "lat": la, "lng": lo, "vantages": vantages}


# ── 3-5. Wikimedia Commons ───────────────────────────────────────────────────
async def _commons(params: dict) -> dict:
    """Commons API call with a short retry for its 'search too busy' errors."""
    base = {
        "action": "query", "format": "json", "formatversion": 2,
        "prop": "imageinfo|categories|coordinates", "iiprop": "url|size|extmetadata",
        "iiurlwidth": 900, "iiextmetadatafilter": "LicenseShortName|Artist|ImageDescription",
        "cllimit": "max",
    }
    last = None
    for attempt in range(3):
        data = await fetch_json(COMMONS_API, params={**base, **params}, provider="commons", timeout=20.0)
        if "error" not in data:
            return data
        last = data["error"].get("code")
        await asyncio.sleep(1.5 * (attempt + 1))
    raise ProviderUnavailable(f"commons: {last}")


def _shape(p: dict, kind: str) -> dict:
    info = (p.get("imageinfo") or [{}])[0]
    meta = info.get("extmetadata") or {}
    artist = _TAG_RE.sub("", (meta.get("Artist") or {}).get("value", "")).strip() or "Unknown author"
    licence = (meta.get("LicenseShortName") or {}).get("value", "see file page")
    title = p["title"].removeprefix("File:")
    name = re.sub(r"\.(jpe?g|png|tiff?)$", "", title, flags=re.I)
    name = re.sub(r"\s*\((cropped|edited|\d+)\)", "", name).replace("_", " ").strip()
    if kind == "360":
        haov, vaov = 360, 180
    else:
        haov, vaov = view_angles(info.get("width", 1), info.get("height", 1))
    coords = (p.get("coordinates") or [{}])[0]
    return {
        "lat": coords.get("lat"), "lng": coords.get("lon"),
        "source": "wikimedia_commons", "kind": kind, "id": f"commons:{p.get('pageid')}",
        "name": name, "panorama_url": info.get("url"), "preview_url": info.get("thumburl") or info.get("url"),
        "type": "equirectangular", "haov": haov, "vaov": vaov, "hotspots": [],
        "width": info.get("width"), "file_page": info.get("descriptionurl"),
        "description": _TAG_RE.sub("", (meta.get("ImageDescription") or {}).get("value", ""))[:300],
        "attribution": f"{artist}, {licence}, via Wikimedia Commons",
    }


def _rank(pages: List[dict]) -> dict[str, List[dict]]:
    """Sort Commons files into true 360s, wide panoramas and good landscape photos."""
    out = {"360": [], "panorama": [], "photo": []}
    for p in pages or []:
        info = (p.get("imageinfo") or [{}])[0]
        w, h = info.get("width", 0), info.get("height", 0)
        if not w or not h or not info.get("url"):
            continue
        cats = " ".join(c.get("title", "") for c in p.get("categories", []))
        text = f"{p.get('title', '')} {cats}"
        if SKIP_HINT.search(p.get("title", "")):
            continue
        ratio = w / h
        if is_equirectangular(w, h, text):
            out["360"].append(_shape(p, "360"))
        elif ratio >= 2.1 and w >= 2500:
            out["panorama"].append(_shape(p, "panorama"))
        elif 1.3 <= ratio < 2.1 and w >= 3000:
            out["photo"].append(_shape(p, "photo"))
    for k in out:
        out[k].sort(key=lambda s: -(s["width"] or 0))
    return out


NEAR_KM = 12
_FILLER = {"the", "of", "and", "in", "at", "india", "near", "city", "view", "360", "panorama"}
# photos a traveller doesn't come to see (a Kerala search once returned a dance troupe and a polytechnic)
_OFF_TOPIC = re.compile(r"\b(bits|iit|nit|ipt|gptc|polytechnic|college|university|campus|school|seminary|assembly|"
                        r"secretariat|office|hospital|slum|hostel|apartment|flat|factory|plant|airport terminal|"
                        r"parking|classroom|yoga asanas|asanas|selfie|wedding|conference|meeting|dance|dancer|"
                        r"dancers|performance|performer|artist|portrait|actor|actress|unsplash|logo|stamp|people|"
                        r"crowd|rally|protest|students|team|workshop|seminar|exhibition stall|bus stand|"
                        r"railway station|platform|toilet|road work|construction)\b", re.I)


def _belongs(s: dict, place: str, lat: Optional[float], lon: Optional[float]) -> bool:
    """Keep a Commons file only if it is really of this place: geotagged nearby, or named after it.
    (A loose text search once put a Kolkata building on Agra's screen.)"""
    if _OFF_TOPIC.search(s.get("name") or ""):
        return False
    if lat is not None and lon is not None and s.get("lat") is not None and s.get("lng") is not None:
        return _haversine_km(lat, lon, s["lat"], s["lng"]) <= NEAR_KM
    words = [w for w in re.findall(r"[a-z]+", norm(place.split(",")[0])) if w not in _FILLER and len(w) > 2]
    title = norm(s.get("name") or "")
    return bool(words) and all(w in title for w in words)


def clean_label(name: str) -> str:
    """'Central Hall - Ground Floor - 360x180 Degree Equirectangular View - Kolkata 2016-06-02 4184-4194' → readable."""
    text = re.sub(r"\b\d{3,5}\s*x\s*\d{3,5}\b", " ", name or "", flags=re.I)
    text = re.sub(r"\b(degree|equirectangular|spherical|panorama|panoramic|360|view|stitched|pano|img|dsc)\b", " ", text, flags=re.I)
    text = re.sub(r"\b\d{4}-\d{2}-\d{2}\b|\b\d{3,}(-\d{3,})?\b", " ", text)
    text = re.sub(r"(\s*[-–,_]\s*)+", " – ", text).strip(" –")
    text = re.sub(r"\s{2,}", " ", text)
    return (text[:70].rsplit(" ", 1)[0] + "…") if len(text) > 72 else (text or "View")


async def commons_views(place: str, lat: Optional[float] = None, lon: Optional[float] = None) -> dict[str, List[dict]]:
    async def load():
        merged = {"360": [], "panorama": [], "photo": []}
        searches = [_commons({"generator": "search", "gsrsearch": f"{place} 360 filetype:bitmap",
                              "gsrnamespace": 6, "gsrlimit": 40})]
        if lat is not None and lon is not None:
            searches.append(_commons({"generator": "geosearch", "ggscoord": f"{lat}|{lon}",
                                      "ggsradius": 10000, "ggsnamespace": 6, "ggslimit": 250}))
        searches.append(_commons({"generator": "search", "gsrsearch": f"{place} panorama filetype:bitmap",
                                  "gsrnamespace": 6, "gsrlimit": 40}))
        for res in await asyncio.gather(*searches, return_exceptions=True):
            if isinstance(res, Exception):
                continue
            ranked = _rank(res.get("query", {}).get("pages", []))
            for k in merged:
                merged[k] += ranked[k]
        for k in merged:
            seen, uniq = set(), []
            for s in merged[k]:
                if not _belongs(s, place, lat, lon):
                    continue
                if s["panorama_url"] not in seen:
                    seen.add(s["panorama_url"])
                    uniq.append(s)
            merged[k] = uniq[:6]
        return merged

    key = f"views:{norm(place)}:{lat and round(lat, 2)}:{lon and round(lon, 2)}"
    return await cached(key, PANO_TTL, load)


async def street_view(lat: float, lon: float) -> Optional[dict]:
    """Walkable street-level imagery (Mapillary) around a point, or None without a token or coverage."""
    try:
        return await _mapillary(lat, lon, limit=6, box_km=2.0)
    except ProviderUnavailable:
        return None


WALK_MAX_KM = 3.0


async def walk_path(a_lat: float, a_lon: float, b_lat: float, b_lon: float, max_steps: int = 8) -> List[dict]:
    """Street-level captures along the way from A to B, in walking order.

    Mapillary has no routing, so we sample points on the straight line (≈ every 150 m, at most
    max_steps) and take the nearest 360 capture to each. Points with no coverage are skipped.
    """
    token = os.environ.get("MAPILLARY_TOKEN")
    total = _haversine_km(a_lat, a_lon, b_lat, b_lon)
    if not token or total > WALK_MAX_KM:
        return []
    n = max(2, min(max_steps, int(total / 0.15) + 1))
    points = [(a_lat + (b_lat - a_lat) * i / (n - 1), a_lon + (b_lon - a_lon) * i / (n - 1)) for i in range(n)]

    async def nearest(lat, lon):
        try:
            scene = await _mapillary(lat, lon, limit=1, box_km=0.12)
        except ProviderUnavailable:
            return None
        return scene["vantages"][0] if scene else None

    found = await asyncio.gather(*(nearest(la, lo) for la, lo in points))
    steps, seen = [], set()
    for v in found:
        if v and v["mapillary_id"] not in seen:
            seen.add(v["mapillary_id"])
            left = round(_haversine_km(v["lat"], v["lng"], b_lat, b_lon) * 1000)
            steps.append({**v, "label": "Arrived" if left < 60 else f"{left} m to go {_direction(v['lat'], v['lng'], b_lat, b_lon)}",
                          "metres_left": left})
    return steps


async def mapillary_thumb(image_id: str) -> Optional[str]:
    """1024 px thumbnail of one Mapillary image: what the street walker is looking at now."""
    token = os.environ.get("MAPILLARY_TOKEN")
    if not token or not re.fullmatch(r"\d{1,20}", str(image_id or "")):
        return None
    try:
        data = await fetch_json(f"https://graph.mapillary.com/{image_id}",
                                params={"access_token": token, "fields": "thumb_1024_url"}, provider="mapillary")
    except ProviderUnavailable:
        return None
    return data.get("thumb_1024_url")


def _as_vantage(s: dict) -> dict:
    label = clean_label(s.get("name") or "View")
    return {
        "label": label, "panorama_url": s["panorama_url"],
        "preview_url": s.get("preview_url") or s["panorama_url"],
        "vision_url": s.get("preview_url") or s["panorama_url"], "attribution": s.get("attribution"),
        "kind": s.get("kind", "360"), "haov": s.get("haov", 360), "vaov": s.get("vaov", 180),
        "file_page": s.get("file_page"), "lat": s.get("lat"), "lng": s.get("lng"),
        "subject": s.get("subject") or label, "about": s.get("about") or s.get("description") or "",
    }


# ── 6. Wikipedia landmarks: a real photo of each named sight ────────────────
MAX_VANTAGES = 12
WIKI_PHOTO_CREDIT = "Photo via Wikipedia / Wikimedia Commons (free licence; author and licence on the file page)"
_THUMB_PX = re.compile(r"/(\d+)px-([^/]+)$")


def _thumb_at(url: str, width: int) -> str:
    """The same Wikimedia thumbnail at another width (unchanged when the URL is an original)."""
    m = _THUMB_PX.search(url or "")
    if not m or int(m.group(1)) <= width:
        return url
    return url[:m.start()] + f"/{width}px-{m.group(2)}"


def landmark_vantage(m: dict) -> dict:
    """A Wikipedia landmark as a viewpoint: its lead photo, named after the landmark, with what it is."""
    ratio = m["image_w"] / max(m["image_h"], 1)
    kind = "panorama" if ratio >= 2.1 else "photo"
    haov, vaov = view_angles(m["image_w"], m["image_h"])
    about = m.get("description") or ""
    if m.get("extract"):
        about = f"{about}. {m['extract']}" if about else m["extract"]
    return {
        "label": m["name"], "subject": m["name"], "about": about[:700],
        "panorama_url": m["image"], "preview_url": _thumb_at(m["image"], 480),
        "vision_url": _thumb_at(m["image"], 1024),
        "attribution": WIKI_PHOTO_CREDIT, "kind": kind, "haov": haov, "vaov": vaov,
        "file_page": f"https://en.wikipedia.org/wiki/File:{m['image_file'].replace(' ', '_')}" if m.get("image_file") else m["wiki"],
        "wiki": m["wiki"], "lat": m["lat"], "lng": m["lon"],
    }


def state_of(place: str) -> Optional[str]:
    """'Kerala' / 'kerala, india' → 'Kerala' when the request is a whole state, else None."""
    from services.providers.geo import _state_place
    found = _state_place(place or "")
    return found.name if found else None


_NOT_A_SIGHT = re.compile(r"\b(dance|music|cuisine|dish|festival|language|literature|cinema|film|people|politic|"
                          r"election|culture of|art form|martial art|history of|economy|demograph)", re.I)


_NAMED_SKIP = re.compile(r"\b(district|division|constituency|tehsil|taluk|block|railway|airport|school|college|"
                         r"university|hospital|company|film|novel|album|song|politician|actor|cricketer|"
                         r"family name|surname|given name|disambiguation)\b", re.I)


def _query_words(place: str) -> set[str]:
    return {w.rstrip("s") for w in re.findall(r"[a-z]{3,}", norm(place)) if w not in _FILLER}


# words that don't single out a place: "fort" alone must not name every fort in India
_GENERIC = {"fort", "qila", "temple", "mandir", "palace", "mahal", "tomb", "maqbara", "lake", "beach", "hill",
            "garden", "park", "museum", "mosque", "masjid", "church", "gate", "darwaza", "ghat", "river", "fall",
            "waterfall", "cave", "market", "bazaar", "dikhao", "dekhna", "mein", "wala", "tour", "street", "road",
            "north", "south", "east", "west", "old", "new", "pradesh"}


def _distinct_words(place: str) -> set[str]:
    from services.providers.geo import STATES
    states = {w for s in STATES for w in s.split()}
    return {w for w in _query_words(place) if w not in _GENERIC and w not in states}


def _names_it(words: set[str], title: str) -> bool:
    """Does a page title name what was asked? 'rohtas' names 'Rohtasgarh', 'sasaram' names 'Sasaram'."""
    return any(len(q) >= 4 and q in t for q in words for t in _query_words(title))


async def _landmarks(place: str, lat: Optional[float], lon: Optional[float], state: Optional[str]):
    """Named sights for the request, each with a big photo: the thing asked for first, then what's famous nearby.
    Returns (landmarks, lat, lon): the point is corrected when the geocoder missed or found a namesake.

    A whole state ("Kerala") means its best-known destinations, not whatever was photographed near its capital.
    """
    from services.providers import wikiplaces

    if state:
        batches = await asyncio.gather(
            wikiplaces.search_landmarks(f"tourist attraction {state}", 25),
            wikiplaces.search_landmarks(f"{state} heritage monument temple fort", 25),
            wikiplaces.search_landmarks(f"{state} hill station beach lake waterfall national park", 25),
        )
        st = norm(state)
        want = re.compile(wikiplaces.SIGHTSEEING + r"|hill station|backwater|tourist|pilgrim", re.I)
        seen, out = set(), []
        for m in (m for b in batches for m in b):
            text = f"{m['name']} {m['description']}"
            if m["name"] in seen or norm(m["name"]) == st or wikiplaces.not_a_sight(m["description"]):
                continue
            if _NOT_A_SIGHT.search(text):  # "Folk dance of Kerala", "Cuisine of Kerala"
                continue
            if st not in norm(f"{m['description']} {m['extract']}") or not want.search(f"{text} {m['extract'][:200]}"):
                continue
            seen.add(m["name"])
            out.append(m)
        out.sort(key=lambda m: -m["views"])
        return out, lat, lon

    words = _distinct_words(place)
    if lat is not None and lon is not None:
        searched, nearby = await asyncio.gather(wikiplaces.search_landmarks(place, 15),
                                                wikiplaces.landmarks_near(lat, lon, 10, 12))
    else:
        searched, nearby = await wikiplaces.search_landmarks(place, 15), []
    # what they named may be a village or a town (Kalpa, Sasaram): only drop admin areas and facilities
    named_any = [m for m in searched if _names_it(words, m["name"]) and not _NAMED_SKIP.search(m["description"])]
    far = lat is not None and named_any and all(_haversine_km(lat, lon, m["lat"], m["lon"]) > 40 for m in named_any)
    if (lat is None or far) and searched:
        # couldn't geocode it, or the geocoder found a namesake elsewhere: trust the page that names it
        best = (named_any or searched)[0]
        lat, lon = best["lat"], best["lon"]
        nearby = await wikiplaces.landmarks_near(lat, lon, 10, 12)

    def close(m):
        return lat is None or _haversine_km(lat, lon, m["lat"], m["lon"]) <= 40

    # 1. pages named in the request ("Rohtasgarh" for "rohtas fort"), 2. famous nearby, 3. other search hits close by
    named = [m for m in named_any if close(m)]
    others = [m for m in searched if close(m) and m not in named and not wikiplaces.not_a_sight(m["description"])]
    if not named:  # "Red Fort Delhi" has no distinctive long word: the best search hits are what they asked for
        named, others = others[:2], others[2:]
    seen, out = set(), []
    for m in [*named, *nearby, *others]:
        if m["name"] not in seen:
            seen.add(m["name"])
            out.append(m)
    return out, lat, lon


async def _safe(coro, default):
    try:
        return await coro
    except ProviderUnavailable:
        return default


def _scene(vantages: List[dict], place: str, source: str, lat, lon, **extra) -> dict:
    """Top-level fields describe vantages[0]; the place, not a file name, is the title."""
    first = vantages[0]
    title = place.split(",")[0].strip()
    return {
        **first, "id": f"view:{norm(place)}:{source}", "source": source,
        "name": title.title() if title.islower() else title, "caption": first["label"], "city": place,
        "lat": first.get("lat") if first.get("lat") is not None else lat,
        "lng": first.get("lng") if first.get("lng") is not None else lon,
        "vantages": vantages, **extra,
    }


async def find_view(place: str, lat: Optional[float] = None, lon: Optional[float] = None) -> Optional[dict]:
    """Every real view of a place we can find, best first, or None when nothing real exists.

    Order: curated 360° tour stops, verified 360s, street-level 360s, Commons 360s, then a real photo of
    each named landmark (Wikipedia), then wide/landscape Commons photos geotagged at the place. Each
    viewpoint says what it shows (subject, about) so the guide can talk about "this building".
    """
    state = state_of(place)
    tour = None if state else tours.find_tour(place, lat, lon)

    # also says where the place really is when the geocoder didn't know it
    marks, lat, lon = await _landmarks(place, lat, lon, state)
    has_point = lat is not None and lon is not None and not state

    street, commons = await asyncio.gather(
        _safe(_mapillary(lat, lon, limit=4), None) if has_point and not tour else asyncio.sleep(0, None),
        _safe(commons_views(place, lat, lon), None) if not state else asyncio.sleep(0, None),
    )
    commons = commons or {"360": [], "panorama": [], "photo": []}

    vantages: List[dict] = []
    if tour:
        t = tours.scene_from_tour(tour)
        about = t.get("description") or ""
        vantages += [{**v, "subject": t["name"], "about": about, "lat": t.get("lat"), "lng": t.get("lng")}
                     for v in t["vantages"]]
    elif state:
        # a state: one 360° stop from each curated tour inside it ("Kerala" → its tours), before the photos
        st = norm(state)
        for t in tours.load():
            if st in norm(f"{t.get('region') or ''} {t['name']}"):
                s = tours.scene_from_tour(t)
                vantages.append({**s["vantages"][0], "label": s["name"], "subject": s["name"],
                                 "about": s.get("description") or "", "lat": s.get("lat"), "lng": s.get("lng")})
    else:
        found = _verified(place, lat, lon)
        if found:
            vantages.append(_as_vantage(found))
    if street:
        vantages += [{**v, "subject": "Street level", "about": ""} for v in street["vantages"]]
    vantages += [_as_vantage(s) for s in commons["360"][:4]]
    vantages += [landmark_vantage(m) for m in marks[:8]]
    if len(vantages) < 6:
        vantages += [_as_vantage(s) for s in (commons["panorama"] + commons["photo"])[:6 - len(vantages)]]

    seen, uniq = set(), []
    for v in vantages:
        if v.get("panorama_url") and v["panorama_url"] not in seen:
            seen.add(v["panorama_url"])
            uniq.append(v)
    uniq = uniq[:MAX_VANTAGES]
    if not uniq:
        return None
    if tour:
        t = tours.scene_from_tour(tour)
        return {**t, **uniq[0], "id": t["id"], "source": t["source"], "name": t["name"], "caption": uniq[0]["label"],
                "lat": t.get("lat"), "lng": t.get("lng"), "vantages": uniq}
    source = "mapillary" if street and uniq[0].get("mapillary_id") else (
        "wikipedia" if uniq[0].get("wiki") else "wikimedia_commons")
    return _scene(uniq, place, source, lat, lon, state=state or "")


# kept for callers that only want true 360s
async def find_panorama(place: str, lat: Optional[float] = None, lon: Optional[float] = None) -> Optional[dict]:
    view = await find_view(place, lat, lon)
    return view if view and view["kind"] == "360" else None
