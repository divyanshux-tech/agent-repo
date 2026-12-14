"""
Geocoding for any place in India.

Open-Meteo geocoding first (fast, no key, no strict rate limit), then
Nominatim/OpenStreetMap as a fallback for neighbourhoods, monuments and
small towns Open-Meteo doesn't know. Nominatim's policy: max 1 request per
second and a real User-Agent — both enforced here.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict
from typing import Optional

from services.providers.base import (
    MinInterval, ProviderUnavailable, cached, fetch_json, norm,
)

OPEN_METEO_GEO = "https://geocoding-api.open-meteo.com/v1/search"
NOMINATIM = "https://nominatim.openstreetmap.org/search"
_nominatim_gate = MinInterval(1.1)
GEO_TTL = 7 * 24 * 3600  # places don't move


@dataclass
class Place:
    name: str
    lat: float
    lon: float
    state: str = ""
    country: str = "India"
    source: str = ""
    # bounding box: south, north, west, east (if known)
    bbox: Optional[tuple[float, float, float, float]] = None

    def to_dict(self) -> dict:
        return asdict(self)


async def _open_meteo(query: str) -> Optional[Place]:
    data = await fetch_json(
        OPEN_METEO_GEO,
        params={"name": query, "count": 5, "language": "en", "format": "json", "countryCode": "IN"},
        provider="open-meteo-geocoding",
    )
    results = data.get("results") or []
    if not results:
        return None
    r = results[0]
    return Place(
        name=r.get("name", query),
        lat=float(r["latitude"]),
        lon=float(r["longitude"]),
        state=r.get("admin1", "") or "",
        country=r.get("country", "India") or "India",
        source="Open-Meteo",
    )


async def _nominatim(query: str) -> Optional[Place]:
    await _nominatim_gate.wait()
    data = await fetch_json(
        NOMINATIM,
        params={"q": query, "format": "jsonv2", "limit": 1, "countrycodes": "in", "addressdetails": 1},
        provider="nominatim",
    )
    if not data:
        return None
    r = data[0]
    bb = r.get("boundingbox")
    addr = r.get("address") or {}
    return Place(
        name=r.get("name") or query,
        lat=float(r["lat"]),
        lon=float(r["lon"]),
        state=addr.get("state", ""),
        source="OpenStreetMap Nominatim",
        bbox=(float(bb[0]), float(bb[1]), float(bb[2]), float(bb[3])) if bb else None,
    )


async def geocode(query: str) -> Place:
    """Resolve a place name to coordinates, or raise ProviderUnavailable."""
    q = (query or "").strip()
    if not q:
        raise ProviderUnavailable("geocode: empty place name")

    async def load() -> Place:
        place = None
        try:
            place = await _open_meteo(q)
        except ProviderUnavailable:
            place = None
        if place is None:
            place = await _nominatim(q)
        if place is None:
            raise ProviderUnavailable(f"geocode: no match for '{q}'")
        return place

    return await cached(f"geo:{norm(q)}", GEO_TTL, load)
