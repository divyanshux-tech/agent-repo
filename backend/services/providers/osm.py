"""
OpenStreetMap via the Overpass API — free, keyless, India-wide.

Answers "where can I eat / drink chai / shop / stay / get help near X":
restaurants, cafés, street food, markets, hotels, homestays, hostels,
police, hospitals, pharmacies, ATMs, attractions and viewpoints, and city
bus routes. Data © OpenStreetMap contributors (ODbL) — attribution required.
"""
from __future__ import annotations

import math
from typing import Dict, List

from services.providers.base import ProviderUnavailable, cached, fetch_json

OVERPASS_URLS = [
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]
ATTRIBUTION = "© OpenStreetMap contributors (ODbL)"
PLACES_TTL = 24 * 3600

# kind → list of (key, regex-of-values) tag filters
KINDS: Dict[str, List[tuple[str, str]]] = {
    "food":       [("amenity", "^(restaurant|fast_food|food_court)$")],
    "cafe":       [("amenity", "^(cafe)$"), ("shop", "^(tea|coffee)$")],
    "street_food":[("amenity", "^(fast_food|food_court)$")],
    "market":     [("amenity", "^(marketplace)$"), ("shop", "^(mall|department_store|bazaar)$")],
    "stay":       [("tourism", "^(hotel|guest_house|hostel|motel|apartment|chalet)$")],
    "hotel":      [("tourism", "^(hotel|motel)$")],
    "homestay":   [("tourism", "^(guest_house|apartment|chalet)$")],
    "hostel":     [("tourism", "^(hostel)$")],
    "attraction": [("tourism", "^(attraction|museum|viewpoint|gallery|zoo)$"), ("historic", "^(monument|fort|castle|memorial|ruins|archaeological_site)$")],
    "viewpoint":  [("tourism", "^(viewpoint)$")],
    "temple":     [("amenity", "^(place_of_worship)$")],
    "police":     [("amenity", "^(police)$")],
    "hospital":   [("amenity", "^(hospital|clinic)$")],
    "pharmacy":   [("amenity", "^(pharmacy)$")],
    "atm":        [("amenity", "^(atm|bank)$")],
    "bus_stop":   [("highway", "^(bus_stop)$"), ("amenity", "^(bus_station)$")],
    "railway_station": [("railway", "^(station)$")],
}

STAY_TYPE_LABEL = {
    "hotel": "Hotel", "motel": "Motel", "guest_house": "Homestay / guest house",
    "hostel": "Hostel", "apartment": "Serviced apartment", "chalet": "Cottage",
}


def _haversine_km(lat1, lon1, lat2, lon2) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def build_query(kind: str, lat: float, lon: float, radius_m: int, limit: int) -> str:
    filters = KINDS.get(kind)
    if not filters:
        raise ValueError(f"Unknown place kind '{kind}'. Use one of: {', '.join(sorted(KINDS))}")
    parts = []
    for key, rx in filters:
        sel = f'["{key}"~"{rx}"]["name"]'
        parts.append(f"nwr{sel}(around:{radius_m},{lat},{lon});")
    return f"[out:json][timeout:20];({''.join(parts)});out center tags {max(limit * 3, 30)};"


async def overpass(query: str) -> dict:
    last: Exception | None = None
    for url in OVERPASS_URLS:
        try:
            return await fetch_json(url, data={"data": query}, method="POST", provider="overpass", timeout=25.0)
        except ProviderUnavailable as exc:
            last = exc
    raise ProviderUnavailable(str(last) if last else "overpass: unavailable")


def _shape(el: dict, lat: float, lon: float) -> dict:
    tags = el.get("tags") or {}
    plat = el.get("lat") or (el.get("center") or {}).get("lat")
    plon = el.get("lon") or (el.get("center") or {}).get("lon")
    kind_tag = tags.get("tourism") or tags.get("amenity") or tags.get("shop") or tags.get("historic") or tags.get("highway") or tags.get("railway")
    addr = ", ".join(x for x in [tags.get("addr:street"), tags.get("addr:suburb") or tags.get("addr:city")] if x)
    return {
        "name": tags.get("name:en") or tags.get("name"),
        "name_local": tags.get("name") if tags.get("name:en") else None,
        "type": kind_tag,
        "type_label": STAY_TYPE_LABEL.get(kind_tag, (kind_tag or "").replace("_", " ").title()),
        "lat": plat,
        "lon": plon,
        "distance_km": round(_haversine_km(lat, lon, plat, plon), 2) if plat and plon else None,
        "cuisine": (tags.get("cuisine") or "").replace(";", ", ") or None,
        "vegetarian": tags.get("diet:vegetarian") in ("yes", "only") or None,
        "opening_hours": tags.get("opening_hours"),
        "phone": tags.get("phone") or tags.get("contact:phone"),
        "website": tags.get("website") or tags.get("contact:website"),
        "stars": tags.get("stars"),
        "address": addr or None,
        "wikipedia": tags.get("wikipedia"),
        "osm_url": f"https://www.openstreetmap.org/{el.get('type')}/{el.get('id')}",
    }


async def find_places(kind: str, lat: float, lon: float, radius_m: int = 3000, limit: int = 12) -> List[dict]:
    radius_m = max(200, min(int(radius_m), 25000))
    query = build_query(kind, lat, lon, radius_m, limit)

    async def load():
        data = await overpass(query)
        seen, out = set(), []
        for el in data.get("elements", []):
            item = _shape(el, lat, lon)
            if not item["name"] or item["name"] in seen or item["lat"] is None:
                continue
            seen.add(item["name"])
            out.append(item)
        # richer entries (with a website/cuisine/hours) first, then nearest
        out.sort(key=lambda p: (-(bool(p["website"]) + bool(p["cuisine"]) + bool(p["opening_hours"]) + bool(p["wikipedia"])), p["distance_km"] or 99))
        return out

    places = await cached(f"osm:{kind}:{round(lat, 3)}:{round(lon, 3)}:{radius_m}", PLACES_TTL, load)
    return places[:limit]


async def bus_routes(lat: float, lon: float, radius_m: int = 1500, limit: int = 15) -> List[dict]:
    """City bus routes passing near a point (route=bus relations)."""
    radius_m = max(300, min(int(radius_m), 5000))
    query = (
        f'[out:json][timeout:25];'
        f'node(around:{radius_m},{lat},{lon})["highway"="bus_stop"]->.stops;'
        f'rel(bn.stops)["type"="route"]["route"="bus"];'
        f'out tags 80;'  # fixed size: the cache is shared by callers with different limits
    )

    async def load():
        data = await overpass(query)
        out, seen = [], set()
        for el in data.get("elements", []):
            t = el.get("tags") or {}
            ref = t.get("ref") or t.get("name")
            if not ref or ref in seen:
                continue
            seen.add(ref)
            out.append({
                "route": t.get("ref"),
                "name": t.get("name"),
                "from": t.get("from"),
                "to": t.get("to"),
                "operator": t.get("operator") or t.get("network"),
                "osm_url": f"https://www.openstreetmap.org/relation/{el.get('id')}",
            })
        return out

    routes = await cached(f"osm:bus:{round(lat, 3)}:{round(lon, 3)}:{radius_m}", PLACES_TTL, load)
    return routes[:limit]


async def bus_stops(lat: float, lon: float, radius_m: int = 800, limit: int = 12) -> List[dict]:
    """Bus stops near a point, nearest first, for the map."""
    radius_m = max(200, min(int(radius_m), 3000))
    query = (f'[out:json][timeout:20];(node(around:{radius_m},{lat},{lon})["highway"="bus_stop"];'
             f'node(around:{radius_m},{lat},{lon})["amenity"="bus_station"];);out {limit * 3};')

    async def load():
        data = await overpass(query)
        out, seen = [], set()
        for el in data.get("elements", []):
            t = el.get("tags") or {}
            name = t.get("name:en") or t.get("name") or "Bus stop"
            key = (name, round(el["lat"], 4), round(el["lon"], 4))
            if key in seen:
                continue
            seen.add(key)
            out.append({"name": name, "lat": el["lat"], "lon": el["lon"],
                        "metres": round(_haversine_km(lat, lon, el["lat"], el["lon"]) * 1000)})
        out.sort(key=lambda s: s["metres"])
        return out

    stops = await cached(f"osm:stops:{round(lat, 3)}:{round(lon, 3)}:{radius_m}", PLACES_TTL, load)
    return stops[:limit]


async def bus_routes_between(a_lat: float, a_lon: float, b_lat: float, b_lon: float,
                             radius_m: int = 900, limit: int = 8) -> List[dict]:
    """Direct bus routes that stop near both A and B (same route relation serves both ends)."""
    import asyncio
    a, b = await asyncio.gather(bus_routes(a_lat, a_lon, radius_m, 40), bus_routes(b_lat, b_lon, radius_m, 40))
    b_urls = {r["osm_url"] for r in b}
    return [r for r in a if r["osm_url"] in b_urls][:limit]


async def route_lines(osm_urls: List[str], max_points: int = 120) -> dict:
    """Simplified line geometry of a few bus route relations: {osm_url: [[lat, lon], ...]} for drawing."""
    ids = [u.rsplit("/", 1)[-1] for u in osm_urls if u and u.rsplit("/", 1)[-1].isdigit()][:4]
    if not ids:
        return {}
    query = f'[out:json][timeout:25];rel(id:{",".join(ids)});out geom;'

    async def load():
        data = await overpass(query)
        lines = {}
        for el in data.get("elements", []):
            pts = []
            for m in el.get("members") or []:
                if m.get("type") == "way" and m.get("geometry") and m.get("role") in ("", "forward", "backward", None):
                    pts.extend([g["lat"], g["lon"]] for g in m["geometry"])
            if pts:
                step = max(1, len(pts) // max_points)
                lines[f"https://www.openstreetmap.org/relation/{el['id']}"] = [
                    [round(p[0], 5), round(p[1], 5)] for p in pts[::step]]
        return lines

    return await cached(f"osm:lines:{','.join(sorted(ids))}", PLACES_TTL, load)
