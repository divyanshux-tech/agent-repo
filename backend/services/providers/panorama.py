"""
360° panoramas for any Indian place — free sources only.

Chain (docs/ARCHITECTURE.md §3.4):
  1. curated scenes in data/panorama_scenes.json (hand-checked, with hotspots)
  2. Wikimedia Commons: text search, then geosearch around the place,
     accepting only real equirectangular images (2:1, wide, tagged 360)
  3. honest empty result — never pass off a flat photo as a 360° view

Commons images carry their own licence; the credit line is returned with
every result and must be shown in the viewer.
"""
from __future__ import annotations

import asyncio
import re
from typing import List, Optional

from services import panorama_service
from services.providers.base import ProviderUnavailable, cached, fetch_json, norm

COMMONS_API = "https://commons.wikimedia.org/w/api.php"
PANO_TTL = 7 * 24 * 3600
MIN_WIDTH = 3000
RATIO_TOLERANCE = 0.03
SPHERE_HINT = re.compile(r"360|equirect|spheric|photo ?sphere|panosphere", re.I)
_TAG_RE = re.compile(r"<[^>]+>")


def is_equirectangular(width: int, height: int, text: str) -> bool:
    """A usable 360° image is 2:1, wide enough to look sharp, and says it is 360."""
    if not width or not height:
        return False
    return (
        abs(width / height - 2.0) <= RATIO_TOLERANCE
        and width >= MIN_WIDTH
        and bool(SPHERE_HINT.search(text or ""))
    )


def _curated(query: str) -> Optional[dict]:
    scene = panorama_service.search_scene(query)
    if not scene:
        return None
    related = [panorama_service.scene_preview(s) for s in panorama_service.get_related_scenes(scene["id"])]
    return {
        "source": "curated",
        "id": scene["id"],
        "name": scene["name"],
        "city": scene["city"],
        "state": scene["state"],
        "panorama_url": scene.get("panorama_url", ""),
        "preview_url": scene.get("preview_url", ""),
        "type": scene.get("type", "equirectangular"),
        "haov": scene.get("haov", 360),
        "vaov": scene.get("vaov", 160),
        "hotspots": scene.get("hotspots", []),
        "lat": scene.get("lat"),
        "lng": scene.get("lng"),
        "narration_hint": scene.get("narration_hint", ""),
        "related": related,
        "attribution": "Panorama via Wikimedia Commons (see file page for licence)",
    }


async def _commons(params: dict) -> dict:
    """Commons API call with a short retry for its 'search too busy' errors."""
    base = {
        "action": "query", "format": "json", "formatversion": 2,
        "prop": "imageinfo|categories", "iiprop": "url|size|extmetadata",
        "iiurlwidth": 640, "iiextmetadatafilter": "LicenseShortName|Artist|ObjectName",
        "cllimit": "max",
    }
    last = None
    for attempt in range(3):
        data = await fetch_json(COMMONS_API, params={**base, **params}, provider="commons")
        if "error" not in data:
            return data
        last = data["error"].get("code")
        await asyncio.sleep(1.5 * (attempt + 1))
    raise ProviderUnavailable(f"commons: {last}")


def _pick(pages: List[dict]) -> List[dict]:
    out = []
    for p in pages or []:
        info = (p.get("imageinfo") or [{}])[0]
        cats = " ".join(c.get("title", "") for c in p.get("categories", []))
        text = f"{p.get('title', '')} {cats}"
        if not is_equirectangular(info.get("width", 0), info.get("height", 0), text):
            continue
        meta = info.get("extmetadata") or {}
        artist = _TAG_RE.sub("", (meta.get("Artist") or {}).get("value", "")).strip() or "Unknown author"
        licence = (meta.get("LicenseShortName") or {}).get("value", "see file page")
        title = p["title"].removeprefix("File:")
        out.append({
            "source": "wikimedia_commons",
            "id": f"commons:{p.get('pageid')}",
            "name": re.sub(r"\.(jpe?g|png|tiff?)$", "", title, flags=re.I),
            "panorama_url": info.get("url"),
            "preview_url": info.get("thumburl") or info.get("url"),
            "type": "equirectangular",
            "haov": 360,
            "vaov": 180,
            "hotspots": [],
            "width": info.get("width"),
            "file_page": info.get("descriptionurl"),
            "attribution": f"{artist}, {licence}, via Wikimedia Commons",
        })
    out.sort(key=lambda s: -(s["width"] or 0))
    return out


async def commons_search(place: str, lat: Optional[float] = None, lon: Optional[float] = None, limit: int = 5) -> List[dict]:
    """Real 360° images of a place on Wikimedia Commons (may be empty)."""
    async def load():
        found: List[dict] = []
        for q in (f"{place} 360", f"{place} equirectangular"):
            data = await _commons({
                "generator": "search", "gsrsearch": f"{q} filetype:bitmap",
                "gsrnamespace": 6, "gsrlimit": 50,
            })
            found += _pick(data.get("query", {}).get("pages", []))
            if found:
                break
        if not found and lat is not None and lon is not None:
            data = await _commons({
                "generator": "geosearch", "ggscoord": f"{lat}|{lon}",
                "ggsradius": 10000, "ggsnamespace": 6, "ggslimit": 500,
            })
            found = _pick(data.get("query", {}).get("pages", []))
        seen, unique = set(), []
        for s in found:
            if s["panorama_url"] not in seen:
                seen.add(s["panorama_url"])
                unique.append(s)
        return unique

    key = f"pano:{norm(place)}:{lat and round(lat, 2)}:{lon and round(lon, 2)}"
    return (await cached(key, PANO_TTL, load))[:limit]


async def find_panorama(place: str, lat: Optional[float] = None, lon: Optional[float] = None) -> Optional[dict]:
    """Best 360° view for a place, or None when no honest 360 exists."""
    scene = _curated(place)
    if scene:
        return scene
    try:
        hits = await commons_search(place, lat, lon, limit=6)
    except ProviderUnavailable:
        return None
    if not hits:
        return None
    best = dict(hits[0])
    best.update(city=place, related=[{k: h[k] for k in ("id", "name", "preview_url")} for h in hits[1:]], alternatives=hits[1:])
    return best
