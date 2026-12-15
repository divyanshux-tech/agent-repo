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


# States and union territories by name → a representative point (capital or centre).
# "Goa" must mean the state, not a village called Goa in Rajasthan.
STATES = {
    "andhra pradesh": (16.5062, 80.6480), "arunachal pradesh": (27.0844, 93.6053), "assam": (26.1445, 91.7362),
    "bihar": (25.5941, 85.1376), "chhattisgarh": (21.2514, 81.6296), "goa": (15.4909, 73.8278),
    "gujarat": (23.0225, 72.5714), "haryana": (29.0588, 76.0856), "himachal pradesh": (31.1048, 77.1734),
    "jharkhand": (23.3441, 85.3096), "karnataka": (12.9716, 77.5946), "kerala": (10.8505, 76.2711),
    "madhya pradesh": (23.2599, 77.4126), "maharashtra": (19.0760, 72.8777), "manipur": (24.8170, 93.9368),
    "meghalaya": (25.5788, 91.8933), "mizoram": (23.7271, 92.7176), "nagaland": (25.6751, 94.1086),
    "odisha": (20.2961, 85.8245), "punjab": (31.6340, 74.8723), "rajasthan": (26.9124, 75.7873),
    "sikkim": (27.3389, 88.6065), "tamil nadu": (13.0827, 80.2707), "telangana": (17.3850, 78.4867),
    "tripura": (23.8315, 91.2868), "uttar pradesh": (26.8467, 80.9462), "uttarakhand": (30.3165, 78.0322),
    "west bengal": (22.5726, 88.3639), "andaman and nicobar islands": (11.6234, 92.7265),
    "chandigarh": (30.7333, 76.7794), "dadra and nagar haveli and daman and diu": (20.3974, 72.8328),
    "delhi": (28.6139, 77.2090), "jammu and kashmir": (34.0837, 74.7973), "ladakh": (34.1526, 77.5771),
    "lakshadweep": (10.5667, 72.6417), "puducherry": (11.9416, 79.8083),
}
STATE_ALIASES = {"orissa": "odisha", "uttaranchal": "uttarakhand", "pondicherry": "puducherry", "j&k": "jammu and kashmir",
                 "kashmir": "jammu and kashmir", "andaman": "andaman and nicobar islands", "new delhi": "delhi",
                 "up": "uttar pradesh", "mp": "madhya pradesh", "hp": "himachal pradesh", "tn": "tamil nadu"}


def _state_place(query: str) -> Optional[Place]:
    key = norm(query).replace(",", " ").replace(" india", "").strip()
    key = STATE_ALIASES.get(key, key)
    if key not in STATES or key == "delhi":  # Delhi the city geocodes fine on its own
        return None
    lat, lon = STATES[key]
    return Place(name=key.title().replace(" And ", " and "), lat=lat, lon=lon, state=key.title().replace(" And ", " and "),
                 source="state")


async def _open_meteo(query: str) -> Optional[Place]:
    data = await fetch_json(
        OPEN_METEO_GEO,
        params={"name": query, "count": 10, "language": "en", "format": "json", "countryCode": "IN"},
        provider="open-meteo-geocoding",
    )
    results = data.get("results") or []
    if not results:
        return None
    # exact-name matches first, then the most populous (a city beats a village of the same name)
    q = norm(query.split(",")[0])
    exact = [r for r in results if norm(r.get("name", "")) == q] or results
    r = max(exact, key=lambda x: (x.get("population") or 0, -exact.index(x)))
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
        place = _state_place(q)
        if place:
            return place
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


PHOTON = "https://photon.komoot.io/api/"


async def _photon(query: str, near: Optional[Place]) -> Optional[Place]:
    params = {"q": query, "limit": 5, "lang": "en"}
    if near:
        params.update(lat=near.lat, lon=near.lon)
    data = await fetch_json(PHOTON, params=params, provider="photon")
    for f in data.get("features") or []:
        props = f.get("properties") or {}
        if props.get("countrycode", "").upper() != "IN":
            continue
        lon, lat = (f.get("geometry") or {}).get("coordinates") or (None, None)
        if lat is None:
            continue
        if near and _km(near.lat, near.lon, lat, lon) > 60:  # same name in another city
            continue
        return Place(name=props.get("name") or query, lat=float(lat), lon=float(lon), state=props.get("state", ""),
                     source="Photon / OpenStreetMap")
    return None


def _km(lat1, lon1, lat2, lon2) -> float:
    import math
    p = math.pi / 180
    a = (math.sin((lat2 - lat1) * p / 2) ** 2
         + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lon2 - lon1) * p / 2) ** 2)
    return 12742 * math.asin(math.sqrt(a))


async def geocode_poi(query: str, city: Optional[str] = None) -> Place:
    """A specific spot — a hotel, station, airport, street or landmark — optionally inside a city.

    City-level geocoding (geocode) only knows towns; this finds the building itself.
    """
    q = (query or "").strip()
    if not q:
        raise ProviderUnavailable("geocode: empty place name")

    async def load() -> Place:
        near = None
        if city:
            try:
                near = await geocode(city)
            except ProviderUnavailable:
                near = None
        for attempt in (q, f"{q}, {city}" if city and norm(city) not in norm(q) else None):
            if not attempt:
                continue
            try:
                place = await _photon(attempt, near)
            except ProviderUnavailable:
                place = None
            if place:
                return place
            place = await _nominatim(attempt)
            if place and (not near or _km(near.lat, near.lon, place.lat, place.lon) <= 60):
                return place
        if near:
            return near  # at least the right city
        return await geocode(q)

    return await cached(f"poi:{norm(q)}:{norm(city or '')}", GEO_TTL, load)
