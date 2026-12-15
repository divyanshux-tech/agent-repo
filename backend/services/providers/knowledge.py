"""
India travel knowledge graph (Wikidata, CC0), loaded once into memory.

Nodes are places with types; edges are computed on demand:
  place —in→ district —in→ state
  place —near→ place            (great-circle distance)
  place —served by→ station     (nearest railway stations, with codes)
Built by scripts/build_knowledge_graph.py.
"""
from __future__ import annotations

import json
import math
import re
from collections import defaultdict
from pathlib import Path
from typing import Iterable, List, Optional

from services.providers.base import norm

PATH = Path(__file__).resolve().parents[2] / "data" / "knowledge_graph.json"
ATTRIBUTION = "Place data from Wikidata (CC0)"

# words people use → graph types
CATEGORY_TYPES = {
    "heritage": ["unesco_site", "monument", "fort", "palace", "stepwell"],
    "monument": ["monument", "unesco_site", "fort", "palace"],
    "unesco": ["unesco_site"],
    "fort": ["fort"],
    "palace": ["palace"],
    "temple": ["hindu_temple", "buddhist_site", "gurdwara"],
    "religious": ["hindu_temple", "mosque", "gurdwara", "church", "buddhist_site"],
    "mosque": ["mosque"],
    "gurdwara": ["gurdwara"],
    "church": ["church"],
    "museum": ["museum"],
    "beach": ["beach"],
    "island": ["island"],
    "hill_station": ["hill_station"],
    "mountain": ["mountain", "mountain_pass", "glacier"],
    "trek": ["trek", "mountain_pass", "glacier", "mountain"],
    "river": ["river"],
    "lake": ["lake", "dam"],
    "waterfall": ["waterfall"],
    "nature": ["national_park", "wildlife_sanctuary", "waterfall", "lake", "garden"],
    "wildlife": ["national_park", "wildlife_sanctuary"],
    "park": ["garden", "national_park"],
    "cave": ["cave"],
    "sightseeing": ["unesco_site", "monument", "fort", "palace", "hindu_temple", "mosque", "gurdwara", "church",
                    "buddhist_site", "museum", "garden", "lake", "waterfall", "stepwell", "beach", "cave"],
}
CATEGORY_NAMES = sorted(CATEGORY_TYPES)

_nodes: List[dict] = []
_by_type: dict[str, List[dict]] = defaultdict(list)
_grid: dict[tuple[int, int], List[dict]] = defaultdict(list)
_by_name: dict[str, List[dict]] = defaultdict(list)


def _cell(lat: float, lon: float) -> tuple[int, int]:
    return int(math.floor(lat * 2)), int(math.floor(lon * 2))  # ~55 km cells


def load() -> None:
    global _nodes
    if _nodes:
        return
    try:
        _nodes = json.loads(PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        _nodes = []
    for n in _nodes:
        for t in n["types"]:
            _by_type[t].append(n)
        _grid[_cell(n["lat"], n["lon"])].append(n)
        for key in {norm(n["name"]), norm(n.get("name_hi") or "")} - {""}:
            _by_name[key].append(n)


def size() -> int:
    load()
    return len(_nodes)


def distance_km(lat1, lon1, lat2, lon2) -> float:
    p = math.pi / 180
    a = (math.sin((lat2 - lat1) * p / 2) ** 2
         + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lon2 - lon1) * p / 2) ** 2)
    return 12742 * math.asin(math.sqrt(min(1.0, a)))


def bearing(lat1, lon1, lat2, lon2) -> float:
    p = math.pi / 180
    y = math.sin((lon2 - lon1) * p) * math.cos(lat2 * p)
    x = math.cos(lat1 * p) * math.sin(lat2 * p) - math.sin(lat1 * p) * math.cos(lat2 * p) * math.cos((lon2 - lon1) * p)
    return (math.atan2(y, x) / p + 360) % 360


def types_for(category: str) -> List[str]:
    c = norm(category).replace(" ", "_").rstrip("s")
    if c in CATEGORY_TYPES:
        return CATEGORY_TYPES[c]
    for key, types in CATEGORY_TYPES.items():
        if key in c or c in key:
            return types
    return CATEGORY_TYPES["sightseeing"]


def public(n: dict, origin: Optional[tuple[float, float]] = None) -> dict:
    out = {k: n.get(k) for k in ("id", "name", "name_hi", "types", "state", "district", "lat", "lon", "wiki", "station_code")}
    out["type"] = n["types"][0].replace("_", " ")
    if n.get("image"):
        out["image"] = n["image"].replace("http://", "https://") + "?width=480"
    if origin:
        out["distance_km"] = round(distance_km(origin[0], origin[1], n["lat"], n["lon"]), 1)
        out["bearing"] = round(bearing(origin[0], origin[1], n["lat"], n["lon"]))
    return out


def nearby(lat: float, lon: float, radius_km: float = 15, types: Optional[Iterable[str]] = None,
           limit: int = 15) -> List[dict]:
    load()
    wanted = set(types) if types else None
    ci, cj = _cell(lat, lon)
    reach = max(1, math.ceil(radius_km / 55))
    hits = []
    for i in range(ci - reach, ci + reach + 1):
        for j in range(cj - reach, cj + reach + 1):
            for n in _grid.get((i, j), []):
                if wanted and not wanted.intersection(n["types"]):
                    continue
                d = distance_km(lat, lon, n["lat"], n["lon"])
                if d <= radius_km:
                    hits.append((n, d))
    # famous first, but a very close place beats a slightly more famous far one
    hits.sort(key=lambda x: -(math.log1p(x[0]["popularity"]) * 2 - x[1] / max(radius_km, 1)))
    return [public(n, (lat, lon)) for n, _ in hits[:limit]]


def discover(types: Iterable[str], state: Optional[str] = None, limit: int = 15) -> List[dict]:
    load()
    types = list(types)
    s = norm(state) if state else None
    seen, out = set(), []
    pool = sorted({id(n): n for t in types for n in _by_type.get(t, [])}.values(), key=lambda n: -n["popularity"])
    for n in pool:
        if s and s not in norm(n.get("state") or "") and s not in norm(n.get("district") or ""):
            continue
        if n["id"] in seen:
            continue
        seen.add(n["id"])
        out.append(public(n))
        if len(out) >= limit:
            break
    return out


def find(name: str) -> Optional[dict]:
    load()
    q = norm(name)
    if q in _by_name:
        return max(_by_name[q], key=lambda n: n["popularity"])
    words = re.findall(r"\w{3,}", q)
    best = None
    for key, ns in _by_name.items():
        if words and all(w in key for w in words):
            cand = max(ns, key=lambda n: n["popularity"])
            if best is None or cand["popularity"] > best["popularity"]:
                best = cand
    return best


def stations_near(lat: float, lon: float, radius_km: float = 15, limit: int = 4) -> List[dict]:
    return nearby(lat, lon, radius_km, ["railway_station"], limit)
