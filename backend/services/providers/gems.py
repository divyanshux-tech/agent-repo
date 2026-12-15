"""
Curated hidden gems of India (data/hidden_gems.json, built by scripts/import_vr_tours.py):
lesser-known places with why they matter, how to reach, the best time and local tips.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import List, Optional

from services.providers.base import norm

PATH = Path(__file__).resolve().parents[2] / "data" / "hidden_gems.json"
ATTRIBUTION = "Curated hidden gems (SafarX community list); photos via Wikimedia Commons"

_gems: Optional[List[dict]] = None


def load() -> List[dict]:
    global _gems
    if _gems is None:
        try:
            _gems = json.loads(PATH.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            _gems = []
    return _gems


def _km(lat1, lon1, lat2, lon2) -> float:
    p = math.pi / 180
    a = (math.sin((lat2 - lat1) * p / 2) ** 2
         + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lon2 - lon1) * p / 2) ** 2)
    return 12742 * math.asin(math.sqrt(min(1.0, a)))


def near(lat: float, lon: float, state: Optional[str] = None, radius_km: float = 250, limit: int = 4) -> List[dict]:
    """Curated gems within a radius, or anywhere in the same state, nearest first."""
    s = norm(state) if state else None
    hits = []
    for g in load():
        d = _km(lat, lon, g["lat"], g["lon"])
        if d <= radius_km or (s and s == norm(g.get("state") or "")):
            hits.append({**g, "distance_km": round(d), "why": g.get("description"), "source": "curated",
                         "image": (g.get("images") or [None])[0]})
    hits.sort(key=lambda g: g["distance_km"])
    return hits[:limit]
