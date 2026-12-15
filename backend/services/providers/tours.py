"""
Curated 360° tours: hand-verified equirectangular images, several vantage
points per site, each with a label and its licence credit, plus a short
story (intro, history, visiting facts, things to look for) the guide narrates from.

Data: data/vr_tours.json, built by scripts/import_vr_tours.py. Every image is a
freely licensed Wikimedia Commons file; the credit travels with it to the screen.

A tour is the best answer the panorama chain can give: several real 360°
views the voice guide can walk the user between ("chalo, ab charbagh se dekhte hain").
"""
from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import List, Optional

from services.providers.base import norm

PATH = Path(__file__).resolve().parents[2] / "data" / "vr_tours.json"
NEAR_KM = 2.0

_tours: Optional[List[dict]] = None


def load() -> List[dict]:
    global _tours
    if _tours is None:
        try:
            _tours = [t for t in json.loads(PATH.read_text(encoding="utf-8")) if t.get("vantages")]
        except (OSError, ValueError):
            _tours = []
    return _tours


def _km(lat1, lon1, lat2, lon2) -> float:
    p = math.pi / 180
    a = (math.sin((lat2 - lat1) * p / 2) ** 2
         + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lon2 - lon1) * p / 2) ** 2)
    return 12742 * math.asin(math.sqrt(min(1.0, a)))


def _words(text: str) -> set[str]:
    return {w.rstrip("s") for w in re.findall(r"[a-z0-9]{3,}", norm(text))}


def find_tour(place: str, lat: Optional[float] = None, lon: Optional[float] = None) -> Optional[dict]:
    """The curated tour a request means, by name first, then by being within ~2 km."""
    tours = load()
    if not tours or not place:
        return None
    q = norm(place)
    qw = _words(place)
    # 1. the tour's own name ("Taj Mahal" in "taj mahal agra", or "varanasi" for "Varanasi")
    for t in tours:
        names = [t["name"].split(",")[0], *t.get("aliases", [])]
        for n in names:
            nw = _words(n)
            if norm(n) == q or (nw and nw <= qw) or (len(q) >= 4 and q in norm(n)):
                return t
    # 2. the region part of the name ("Delhi" → "Qutub Minar, Delhi")
    for t in tours:
        if "," in t["name"] and norm(t["name"].split(",", 1)[1]) == q:
            return t
    # 3. standing next to it
    if lat is not None and lon is not None:
        near = [(t, _km(lat, lon, t["lat"], t["lon"])) for t in tours if t.get("lat") is not None]
        near = [x for x in near if x[1] <= NEAR_KM]
        if near:
            return min(near, key=lambda x: x[1])[0]
    return None


def commons_thumb(url: str, width: int = 960) -> str:
    """A small preview of a Commons image, for the blurred placeholder while the full panorama loads."""
    m = re.match(r"(https://upload\.wikimedia\.org/wikipedia/commons)/thumb/(.+?)/(\d+)px-([^/]+)$", url)
    if m:
        return f"{m.group(1)}/thumb/{m.group(2)}/{width}px-{m.group(4)}"
    m = re.match(r"(https://upload\.wikimedia\.org/wikipedia/commons)/([0-9a-f]/[0-9a-f]{2})/([^/]+)$", url)
    if m:
        return f"{m.group(1)}/thumb/{m.group(2)}/{m.group(3)}/{width}px-{m.group(3)}"
    return url


def scene_from_tour(t: dict) -> dict:
    vantages = [{
        "label": v.get("label") or f"View {i + 1}",
        "panorama_url": v["url"],
        "preview_url": commons_thumb(v["url"]),
        "vision_url": commons_thumb(v["url"], 1280),
        "attribution": v.get("credit") or "Wikimedia Commons",
        "kind": "360", "haov": 360, "vaov": 180,
    } for i, v in enumerate(t["vantages"])]
    first = vantages[0]
    return {
        **first,
        "id": f"tour:{t['id']}", "tour_id": t["id"], "source": "curated_tour",
        "name": t["name"].split(",")[0], "caption": first["label"],
        "city": "", "state": t.get("region") or "",
        "lat": t.get("lat"), "lng": t.get("lon"),
        "description": t.get("description"),
        "vantages": vantages,
        "story": t.get("story"),
    }
