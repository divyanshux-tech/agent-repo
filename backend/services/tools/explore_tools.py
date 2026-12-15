"""
Knowledge-graph tools: discover places across India by category, and the
city explorer ("Lucknow station se sabse sasta kaise ghumein?").

Local fares are typical ranges for Indian cities, always marked as estimates.
"""
from __future__ import annotations

import re
from typing import List, Optional

from services.providers import knowledge, osm, wikiplaces
from services.providers.base import ProviderUnavailable, ToolResult
from services.providers.geo import geocode
from services.tools.registry import Param, registry

# Cities with an operating metro (public knowledge; update as networks open)
METRO_CITIES = {
    "delhi", "new delhi", "noida", "gurugram", "gurgaon", "faridabad", "ghaziabad", "mumbai", "navi mumbai",
    "kolkata", "chennai", "bengaluru", "bangalore", "hyderabad", "lucknow", "jaipur", "kochi", "ahmedabad",
    "gandhinagar", "nagpur", "pune", "kanpur", "agra", "bhopal", "indore", "patna", "meerut",
}


def leg_options(km: float, metro: bool) -> List[dict]:
    """Ways to cover one leg inside a city, cheapest first (estimates)."""
    opts = []
    if km <= 1.2:
        opts.append({"mode": "walk", "cost_inr": [0, 0], "time_min": round(km / 4.5 * 60)})
    if km <= 8:
        opts.append({"mode": "shared auto / e-rickshaw", "cost_inr": [10, round(15 + km * 4)], "time_min": round(km / 14 * 60 + 6)})
    if metro and km >= 2.5:
        opts.append({"mode": "metro", "cost_inr": [10, min(60, round(10 + km * 3))], "time_min": round(km / 32 * 60 + 12)})
    opts.append({"mode": "city bus", "cost_inr": [10, min(45, round(10 + km * 1.5))], "time_min": round(km / 15 * 60 + 12)})
    opts.append({"mode": "auto (reserved)", "cost_inr": [round(30 + km * 13), round(40 + km * 18)], "time_min": round(km / 20 * 60 + 4)})
    opts.append({"mode": "app cab", "cost_inr": [round(60 + km * 13), round(90 + km * 20)], "time_min": round(km / 22 * 60 + 6)})
    opts.sort(key=lambda o: (o["cost_inr"][0], o["time_min"]))
    return opts


def order_route(start: tuple[float, float], stops: List[dict]) -> List[dict]:
    """Greedy nearest-next ordering: a sensible single-day loop from the start point."""
    left, route, here = list(stops), [], start
    while left:
        nxt = min(left, key=lambda s: knowledge.distance_km(here[0], here[1], s["lat"], s["lon"]))
        nxt = {**nxt, "leg_km": round(knowledge.distance_km(here[0], here[1], nxt["lat"], nxt["lon"]), 1)}
        route.append(nxt)
        left = [s for s in left if s["id"] != nxt["id"]]
        here = (nxt["lat"], nxt["lon"])
    return route


# ── OpenStreetMap fallback, used until data/knowledge_graph.json is built ─────
# Graph categories that map to a narrower OSM kind; everything else uses "attraction".
_OSM_KIND = {"temple": "temple", "religious": "temple", "mosque": "temple", "gurdwara": "temple", "church": "temple"}


def _from_osm(p: dict, origin: tuple[float, float]) -> dict:
    """Shape an OSM place like a graph node so the rest of the code is shared."""
    return {
        "id": p["osm_url"], "name": p["name"], "name_hi": p.get("name_local"), "types": [p.get("type") or "attraction"],
        "type": (p.get("type_label") or "place").lower(), "state": None, "district": None,
        "lat": p["lat"], "lon": p["lon"], "wiki": None, "station_code": None,
        "distance_km": round(knowledge.distance_km(origin[0], origin[1], p["lat"], p["lon"]), 1),
        "bearing": round(knowledge.bearing(origin[0], origin[1], p["lat"], p["lon"])),
    }


async def _osm_places(kind: str, lat: float, lon: float, radius_km: float, limit: int) -> List[dict]:
    try:
        found = await osm.find_places(kind, lat, lon, radius_m=int(radius_km * 1000), limit=limit * 3)
    except ProviderUnavailable:
        return []
    # find_places already ranks well-documented places (wikipedia/website tags) first
    return [_from_osm(p, (lat, lon)) for p in found][:limit]


def _from_wiki(p: dict, origin: tuple[float, float]) -> dict:
    """Shape a Wikipedia place like a graph node."""
    desc = p.get("description") or ""
    kind = re.sub(r"\s+(in|at|of|near)\s+.*$", "", desc, flags=re.I).strip() or "place"
    return {
        "id": p["wiki"], "name": p["name"], "name_hi": None, "types": ["sight"], "type": kind[:40].lower(),
        "state": None, "district": None, "lat": p["lat"], "lon": p["lon"], "wiki": p["wiki"],
        "image": p.get("image"), "station_code": None,
        "distance_km": round(knowledge.distance_km(origin[0], origin[1], p["lat"], p["lon"]), 1),
        "bearing": round(knowledge.bearing(origin[0], origin[1], p["lat"], p["lon"])),
    }


async def _live_places(category: str, lat: float, lon: float, radius_km: float, limit: int) -> tuple[List[dict], str]:
    """No graph (or nothing in it here): famous places from Wikipedia first, OpenStreetMap to fill up."""
    wiki = [_from_wiki(p, (lat, lon)) for p in await wikiplaces.famous_near(lat, lon, category, min(radius_km, 10), limit)]
    if len(wiki) >= min(limit, 6):
        return wiki, wikiplaces.ATTRIBUTION
    kind = _OSM_KIND.get(knowledge.norm(category).rstrip("s"), "attraction")
    names = {p["name"].lower() for p in wiki}
    extra = [p for p in await _osm_places(kind, lat, lon, min(radius_km, 8), limit) if p["name"].lower() not in names]
    places = (wiki + extra)[:limit]
    source = wikiplaces.ATTRIBUTION if wiki and not extra else osm.ATTRIBUTION if not wiki else \
        f"{wikiplaces.ATTRIBUTION}; {osm.ATTRIBUTION}"
    return places, source


def _graph_ready() -> bool:
    return knowledge.size() > 0


def _attribution() -> str:
    return knowledge.ATTRIBUTION if _graph_ready() else osm.ATTRIBUTION


@registry.tool(
    "discover_places",
    "Discover famous places in India by category from the travel knowledge graph: heritage, monuments, UNESCO sites, "
    "forts, palaces, temples, mosques, gurdwaras, churches, museums, beaches, islands, hill stations, mountains, treks, "
    "rivers, lakes, waterfalls, wildlife, parks, caves. Filter by state, or search near a place.",
    tags=["chat", "voice"],
    category=Param("string", "What kind of place", required=True, enum=knowledge.CATEGORY_NAMES),
    state=Param("string", "Indian state or district to search in, e.g. 'Uttarakhand' or 'Goa'"),
    near=Param("string", "Search around this place instead, e.g. 'Udaipur'"),
    radius_km=Param("number", "Radius when searching near a place", default=60),
)
async def discover_places(category: str, state: Optional[str] = None, near: Optional[str] = None,
                          radius_km: float = 60) -> ToolResult:
    types = knowledge.types_for(category)
    where = state or near or "India"
    places, source = [], _attribution()
    if _graph_ready():
        if near:
            loc = await geocode(near)
            places = knowledge.nearby(loc.lat, loc.lon, min(radius_km, 300), types, limit=15)
            where = loc.name
        else:
            places = knowledge.discover(types, state=state, limit=15)
    if not places and (near or state):
        # No graph yet, or nothing in it for this town ("Lucknow" is a city, not a state): look around it live.
        try:
            loc = await geocode(near or state)
        except ProviderUnavailable:
            loc = None
        if loc:
            where = loc.name
            places, source = await _live_places(category, loc.lat, loc.lon, radius_km, limit=15)
    label = category.replace("_", " ")
    speak = (f"Top {label} picks around {where}: " + ", ".join(p["name"] for p in places[:4]) + "."
             if places else f"I couldn't reach the map for {label} places in {where} just now. Try again in a moment.")
    return ToolResult(data={"category": category, "where": where, "places": places}, speak=speak,
                      ui_event="SHOW_DISCOVER", attribution=[source])


@registry.tool(
    "city_explorer",
    "City guide graph: from a starting point (the railway station by default, or any landmark/hotel) list the top "
    "sights in the city with distance, the cheapest way to reach each (walk, shared auto, metro, city bus, auto, cab) "
    "and a sensible order to visit them. Use for 'Lucknow station se sasta kaise ghumein', 'what to see in Jaipur in a day'.",
    tags=["chat", "voice"],
    city=Param("string", "City to explore", required=True),
    start=Param("string", "Starting point; default is the city's main railway station"),
    interests=Param("string", "Optional focus: heritage, religious, nature, museum, food… (default: sightseeing)"),
    max_stops=Param("integer", "How many sights to include, 3-10", default=6),
)
async def city_explorer(city: str, start: Optional[str] = None, interests: Optional[str] = None,
                        max_stops: int = 6) -> ToolResult:
    loc = await geocode(city)
    metro = knowledge.norm(loc.name) in METRO_CITIES or knowledge.norm(city) in METRO_CITIES

    # starting node
    start_node = None
    if start and "station" not in start.lower():
        try:
            s = await geocode(f"{start}, {loc.name}")
            start_node = {"name": start, "lat": s.lat, "lon": s.lon, "kind": "landmark"}
        except ProviderUnavailable:
            start_node = None
    if start_node is None:
        if _graph_ready():
            stations = knowledge.stations_near(loc.lat, loc.lon, 12, limit=5)
        else:
            stations = await _osm_places("railway_station", loc.lat, loc.lon, 12, limit=5)
        if start and stations:
            words = [w for w in knowledge.norm(start).split() if w not in ("station", "railway", "junction")]
            match = [s for s in stations if any(w in knowledge.norm(s["name"]) for w in words)]
            stations = match or stations
        if stations:
            st = stations[0]
            start_node = {"name": st["name"], "lat": st["lat"], "lon": st["lon"], "kind": "station",
                          "station_code": st.get("station_code")}
        else:
            start_node = {"name": loc.name, "lat": loc.lat, "lon": loc.lon, "kind": "city centre"}

    origin = (start_node["lat"], start_node["lon"])
    types = knowledge.types_for(interests or "sightseeing")
    want = max(3, min(int(max_stops or 6), 10))
    sights, source = [], _attribution()
    if _graph_ready():
        sights = knowledge.nearby(origin[0], origin[1], 18, types, limit=want)
    if not sights:
        sights, source = await _live_places(interests or "sightseeing", origin[0], origin[1], 10, limit=want)
    for s in sights:
        opts = leg_options(s["distance_km"], metro)
        s["cheapest"] = opts[0]
        s["options"] = opts[:3]
    route = order_route(origin, sights)
    day_cost = [0, 0]
    for stop in route:
        best = leg_options(stop["leg_km"], metro)[0]
        stop["leg_mode"] = best["mode"]
        stop["leg_cost_inr"] = best["cost_inr"]
        day_cost[0] += best["cost_inr"][0]
        day_cost[1] += best["cost_inr"][1]

    if sights:
        first = route[0]
        speak = (f"From {start_node['name']}, start with {first['name']} ({first['leg_km']} km, "
                 f"{first['leg_mode']}). A full loop of {len(route)} sights costs roughly ₹{day_cost[0]}–{day_cost[1]} "
                 f"per person in local transport" + (", and the metro helps for longer hops." if metro else "."))
    else:
        speak = f"I don't have sights mapped around {loc.name} yet."
    return ToolResult(
        data={"city": loc.to_dict(), "start": start_node, "metro": metro, "sights": sights, "route": route,
              "day_transport_inr": day_cost,
              "note": "Local fares are typical ranges; shared autos and buses are cheapest, prices vary by city."},
        speak=speak, ui_event="SHOW_CITY_GRAPH", attribution=[source],
    )
