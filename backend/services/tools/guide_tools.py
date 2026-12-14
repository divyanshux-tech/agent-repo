"""
Keyless travel-guide tools (Phase 1): weather, places, stays, routes, bus
routes, city guide, hidden gems, best season, safety, 360° view, budget split.

Every tool returns ToolResult(data, speak, ui_event, attribution). `speak`
is a short plain-English line; the voice persona turns it into Hinglish.
Prices without a live source are labelled as estimates — never as quotes.
"""
from __future__ import annotations

import asyncio
import math
from services.providers import osm, panorama, routing, safety, weather, wikivoyage
from services.providers.base import ProviderUnavailable, ToolResult
from services.providers.geo import geocode
from services.tools.registry import Param, registry
from services.tools.travel_tools import booking_links

PLACE = Param("string", "City, town or landmark in India, e.g. 'Jaipur' or 'Hawa Mahal'", required=True)

PLACE_KINDS = ["food", "cafe", "street_food", "market", "attraction", "viewpoint", "temple",
               "police", "hospital", "pharmacy", "atm", "bus_stop", "railway_station"]


def _names(items, n=3) -> str:
    names = [i["name"] for i in items[:n] if i.get("name")]
    return ", ".join(names)


# ── weather ──────────────────────────────────────────────────────────────────
@registry.tool(
    "get_weather",
    "Current weather and daily forecast (up to 14 days) for a place in India, with packing tips.",
    tags=["chat", "voice"],
    place=PLACE,
    days=Param("integer", "Number of forecast days, 1-14", default=5),
)
async def get_weather(place: str, days: int = 5) -> ToolResult:
    loc = await geocode(place)
    wx = await weather.forecast(loc.lat, loc.lon, days)
    cur, today = wx["current"], (wx["days"] or [{}])[0]
    speak = (
        f"Right now in {loc.name} it's {cur['temp_c']:.0f}°C and {cur['condition']}. "
        f"Today ranges {today.get('min_c', 0):.0f} to {today.get('max_c', 0):.0f}°C"
        + (f" with a {today['rain_chance']}% chance of rain." if today.get("rain_chance") is not None else ".")
    ) if cur.get("temp_c") is not None else f"I got the forecast for {loc.name}."
    return ToolResult(data={"place": loc.to_dict(), **wx}, speak=speak, ui_event="SHOW_WEATHER",
                      attribution=[weather.ATTRIBUTION])


# ── places (food, cafés, markets, attractions, services) ────────────────────
@registry.tool(
    "find_places",
    "Find named places near a location from OpenStreetMap: restaurants, cafés, street food, markets, "
    "attractions, viewpoints, temples, police, hospitals, pharmacies, ATMs, bus stops, railway stations.",
    tags=["chat", "voice"],
    place=PLACE,
    kind=Param("string", "What to look for", required=True, enum=PLACE_KINDS),
    radius_km=Param("number", "Search radius in km (0.2-25)", default=3.0),
)
async def find_places(place: str, kind: str, radius_km: float = 3.0) -> ToolResult:
    loc = await geocode(place)
    items = await osm.find_places(kind, loc.lat, loc.lon, radius_m=int(radius_km * 1000), limit=12)
    label = kind.replace("_", " ")
    speak = (f"I found {len(items)} {label} spots near {loc.name}, like {_names(items)}."
             if items else f"OpenStreetMap has no {label} listed within {radius_km:g} km of {loc.name}.")
    return ToolResult(data={"place": loc.to_dict(), "kind": kind, "results": items}, speak=speak,
                      ui_event="SHOW_PLACES", attribution=[osm.ATTRIBUTION])


# ── stays ────────────────────────────────────────────────────────────────────
# Typical per-night bands in INR, used only for comparison and always flagged
# as estimates. unit: what one booking covers.
STAY_BANDS = {
    "hostel":      {"unit": "bed",  "capacity": 1, "inr": (500, 1200)},
    "guest_house": {"unit": "room", "capacity": 2, "inr": (1200, 3000)},
    "hotel":       {"unit": "room", "capacity": 2, "inr": (2000, 6000)},
    "apartment":   {"unit": "unit", "capacity": 5, "inr": (2500, 7000)},
}
STAY_LABELS = {"hostel": "Hostel dorm", "guest_house": "Homestay / guest house",
               "hotel": "Hotel", "apartment": "Whole homestay / serviced apartment"}


def compare_stays(travellers: int, nights: int) -> list[dict]:
    """Cost per person for each stay type for a group size — estimates."""
    rows = []
    for key, band in STAY_BANDS.items():
        if key == "apartment" and travellers < 3:
            continue
        units = math.ceil(travellers / band["capacity"])
        lo, hi = band["inr"]
        total = (units * lo * nights, units * hi * nights)
        rows.append({
            "type": key, "label": STAY_LABELS[key], "units": units, "unit": band["unit"],
            "total_inr": list(total),
            "per_person_per_night_inr": [round(units * lo / travellers), round(units * hi / travellers)],
            "estimate": True,
        })
    rows.sort(key=lambda r: r["per_person_per_night_inr"][0])
    if rows:
        rows[0]["best_value"] = True
    return rows


@registry.tool(
    "find_stays",
    "Hotels, homestays, guest houses and hostels near a place, plus which type is best value for "
    "a solo traveller or a group and the per-person cost split (estimated price bands).",
    tags=["chat", "voice"],
    place=PLACE,
    travellers=Param("integer", "Number of people", default=1),
    nights=Param("integer", "Number of nights", default=1),
    kind=Param("string", "Type of stay", enum=["stay", "hotel", "homestay", "hostel"], default="stay"),
)
async def find_stays(place: str, travellers: int = 1, nights: int = 1, kind: str = "stay") -> ToolResult:
    travellers, nights = max(1, travellers), max(1, nights)
    loc = await geocode(place)
    items = await osm.find_places(kind, loc.lat, loc.lon, radius_m=4000, limit=15)
    comparison = compare_stays(travellers, nights)
    best = comparison[0]
    who = "solo" if travellers == 1 else f"{travellers} people"
    speak = (
        f"For {who}, a {best['label'].lower()} usually works out cheapest — roughly ₹"
        f"{best['per_person_per_night_inr'][0]:,}–{best['per_person_per_night_inr'][1]:,} per person per night. "
        + (f"Options near {loc.name} include {_names(items)}." if items else f"I couldn't find listed stays near {loc.name}.")
    )
    return ToolResult(
        data={"place": loc.to_dict(), "travellers": travellers, "nights": nights, "results": items,
              "comparison": comparison,
              "book": booking_links("stay", "", loc.name, None, travellers, nights),
              "note": "Prices are typical ranges, not live rates. Check the booking site for today's price."},
        speak=speak, ui_event="SHOW_HOTELS", attribution=[osm.ATTRIBUTION],
    )


# ── routes ───────────────────────────────────────────────────────────────────
@registry.tool(
    "plan_route",
    "Road distance and driving time between two places in India, with a cheapest/fastest comparison "
    "of travel modes (auto, cab, bus, train, flight — estimated costs).",
    tags=["chat", "voice"],
    origin=Param("string", "Starting place", required=True),
    destination=Param("string", "Destination place", required=True),
)
async def plan_route(origin: str, destination: str) -> ToolResult:
    a, b = await asyncio.gather(geocode(origin), geocode(destination))
    try:
        road = await routing.drive_route(a.lat, a.lon, b.lat, b.lon)
    except ProviderUnavailable:
        road = None
    if road:
        distance = road["distance_km"]
    else:  # straight line × typical Indian road detour factor
        distance = round(osm._haversine_km(a.lat, a.lon, b.lat, b.lon) * 1.3, 1)
    modes = routing.mode_estimates(distance, road["duration_min"] if road else None)
    cheapest = next((m for m in modes if m.get("cheapest")), None)
    fastest = next((m for m in modes if m.get("fastest")), None)
    speak = f"{a.name} to {b.name} is about {distance:.0f} km by road"
    if road:
        hrs, mins = divmod(road["duration_min"], 60)
        speak += f", around {hrs} hours {mins} minutes of driving" if hrs else f", around {mins} minutes of driving"
    speak += "."
    if cheapest and fastest:
        speak += f" Cheapest is usually {cheapest['mode']}; fastest is {fastest['mode']}."
    return ToolResult(
        data={"origin": a.to_dict(), "destination": b.to_dict(), "road": road,
              "distance_km": distance, "road_distance_estimated": road is None, "modes": modes},
        speak=speak, ui_event="SHOW_ROUTE", attribution=[routing.ATTRIBUTION],
    )


@registry.tool(
    "bus_routes",
    "City bus routes that stop near a place (route numbers and endpoints from OpenStreetMap). "
    "Not a live timetable.",
    tags=["chat", "voice"],
    place=PLACE,
)
async def bus_routes(place: str) -> ToolResult:
    loc = await geocode(place)
    routes = await osm.bus_routes(loc.lat, loc.lon)
    label = lambda r: r.get("route") or r.get("name")  # noqa: E731
    speak = (f"Buses near {loc.name} include routes " + ", ".join(label(r) for r in routes[:4]) + "."
             if routes else f"OpenStreetMap has no city bus routes mapped near {loc.name}.")
    return ToolResult(data={"place": loc.to_dict(), "routes": routes}, speak=speak,
                      ui_event="SHOW_BUS_ROUTES", attribution=[osm.ATTRIBUTION])


# ── guide ────────────────────────────────────────────────────────────────────
@registry.tool(
    "city_guide",
    "Travel guide for a destination: overview, top sights, things to do, where to eat and shop, "
    "getting around, and best months to visit.",
    tags=["chat", "voice"],
    place=PLACE,
)
async def city_guide(place: str) -> ToolResult:
    g = await wikivoyage.city_guide(place)
    climate = g.get("climate") or {}
    data = {
        "title": g["title"], "url": g["url"], "intro": g.get("intro"),
        "see": (g.get("see") or [])[:10], "do": (g.get("do") or [])[:8],
        "eat": (g.get("eat") or [])[:8], "buy": (g.get("buy") or [])[:6],
        "get_around": (g.get("get_around") or "")[:1200],
        "best_months": climate.get("best_months"),
    }
    speak = (g.get("intro") or "").split(". ")[0][:220]
    if data["see"]:
        speak += f". Must-sees include {_names(data['see'])}."
    if climate.get("best_months"):
        speak += f" Best time to visit: {', '.join(climate['best_months'])}."
    return ToolResult(data=data, speak=speak.strip(". ") + ".", ui_event="SHOW_GUIDE",
                      attribution=[wikivoyage.attribution(g)])


@registry.tool(
    "hidden_gems",
    "Lesser-known spots around a place: viewpoints and attractions locals know, beyond the famous sights.",
    tags=["chat", "voice"],
    place=PLACE,
)
async def hidden_gems(place: str) -> ToolResult:
    loc = await geocode(place)

    async def osm_kind(kind):
        try:
            return await osm.find_places(kind, loc.lat, loc.lon, radius_m=12000, limit=25)
        except ProviderUnavailable:
            return []

    async def guide_see():
        try:
            g = await wikivoyage.city_guide(place)
            return (g.get("see") or []) + (g.get("do") or []), wikivoyage.attribution(g)
        except ProviderUnavailable:
            return [], None

    viewpoints, attractions, (listings, wv_attr) = await asyncio.gather(
        osm_kind("viewpoint"), osm_kind("attraction"), guide_see())
    famous = {i["name"].lower() for i in attractions if i.get("wikipedia")}
    gems = []
    # mapped by locals but without a Wikipedia article ⇒ off the tourist trail
    for item in viewpoints + attractions:
        if item.get("wikipedia") or item["name"].lower() in famous:
            continue
        gems.append({**item, "why": "Mapped by locals, rarely in guidebooks", "source": "openstreetmap"})
    # the guidebook's later listings are the less obvious ones
    for item in listings[6:]:
        if item.get("description") and item["name"].lower() not in famous:
            gems.append({**item, "why": "From the Wikivoyage guide, beyond the top sights", "source": "wikivoyage"})
    seen, unique = set(), []
    for g in gems:
        if g["name"].lower() not in seen:
            seen.add(g["name"].lower())
            unique.append(g)
    unique = unique[:12]
    speak = (f"Some lesser-known spots around {loc.name}: {_names(unique, 4)}."
             if unique else f"I couldn't find off-the-beaten-path spots mapped around {loc.name}.")
    attribution = [osm.ATTRIBUTION] + ([wv_attr] if wv_attr else [])
    return ToolResult(data={"place": loc.to_dict(), "gems": unique}, speak=speak,
                      ui_event="SHOW_PLACES", attribution=attribution)


@registry.tool(
    "best_season",
    "Best months to visit a destination, from its monthly climate (temperature and rainfall).",
    tags=["chat", "voice"],
    place=PLACE,
)
async def best_season(place: str) -> ToolResult:
    g = await wikivoyage.city_guide(place)
    climate = g.get("climate")
    if not climate:
        return ToolResult(data={"place": place, "climate": None},
                          speak=f"I don't have monthly climate data for {place}.",
                          attribution=[wikivoyage.attribution(g)])
    parts = []
    if climate["best_months"]:
        parts.append(f"The most comfortable months for {g['title']} are {', '.join(climate['best_months'])}")
    else:
        parts.append(f"{g['title']} has no fully mild month; pick the coolest dry ones")
    if climate["hot_months"]:
        parts.append(f"it gets very hot in {', '.join(climate['hot_months'])}")
    if climate["wet_months"]:
        parts.append(f"the heaviest rain is in {', '.join(climate['wet_months'])}")
    return ToolResult(data={"place": g["title"], "climate": climate}, speak="; ".join(parts) + ".",
                      ui_event="SHOW_SEASON", attribution=[wikivoyage.attribution(g)])


# ── safety ───────────────────────────────────────────────────────────────────
@registry.tool(
    "safety_check",
    "Safety brief for a place: emergency numbers, nearest police stations, hospitals and pharmacies, "
    "and local safety and health notes.",
    tags=["chat", "voice"],
    place=PLACE,
)
async def safety_check(place: str) -> ToolResult:
    loc = await geocode(place)
    brief = await safety.safety_brief(loc.lat, loc.lon, place)
    police = brief["nearest"]["police"]
    hospitals = brief["nearest"]["hospitals"]
    speak = "In any emergency in India, dial 112. The tourist helpline is 1363."
    if police:
        speak += f" Nearest police: {police[0]['name']}."
    if hospitals:
        speak += f" Nearest hospital: {hospitals[0]['name']}."
    attribution = brief.pop("attribution")
    return ToolResult(data={"place": loc.to_dict(), **brief}, speak=speak, ui_event="SHOW_SAFETY",
                      attribution=attribution)


# ── 360° view ────────────────────────────────────────────────────────────────
@registry.tool(
    "show_panorama",
    "Open a live 360° panoramic view of a place or landmark in India, if a real 360° image exists.",
    tags=["chat", "voice"],
    place=PLACE,
)
async def show_panorama(place: str) -> ToolResult:
    lat = lon = None
    try:
        loc = await geocode(place)
        lat, lon = loc.lat, loc.lon
    except ProviderUnavailable:
        pass
    scene = await panorama.find_panorama(place, lat, lon)
    if not scene:
        return ToolResult(data={"place": place, "scene": None},
                          speak=f"I couldn't find a real 360° view of {place} yet. I can show photos and a guide instead.")
    return ToolResult(data={"place": place, "scene": scene},
                      speak=f"Opening a 360° view of {scene['name']}. Drag to look around.",
                      ui_event="SHOW_PANORAMA", attribution=[scene["attribution"]])


# ── budget ───────────────────────────────────────────────────────────────────
BUDGET_SPLITS = {
    "backpacker": {"stay": 0.28, "food": 0.27, "local_transport": 0.15, "intercity_travel": 0.15, "activities": 0.07, "buffer": 0.08},
    "standard":   {"stay": 0.38, "food": 0.20, "local_transport": 0.10, "intercity_travel": 0.15, "activities": 0.10, "buffer": 0.07},
    "luxury":     {"stay": 0.50, "food": 0.18, "local_transport": 0.08, "intercity_travel": 0.12, "activities": 0.08, "buffer": 0.04},
}


def split_budget_plan(total_inr: float, travellers: int, days: int, style: str) -> dict:
    travellers, days = max(1, travellers), max(1, days)
    split = BUDGET_SPLITS.get(style, BUDGET_SPLITS["standard"])
    categories = []
    for name, share in split.items():
        amount = total_inr * share
        categories.append({
            "category": name, "share": share, "total_inr": round(amount),
            "per_person_inr": round(amount / travellers),
            "per_person_per_day_inr": round(amount / travellers / days),
        })
    return {
        "total_inr": round(total_inr), "travellers": travellers, "days": days, "style": style,
        "per_person_inr": round(total_inr / travellers),
        "per_person_per_day_inr": round(total_inr / travellers / days),
        "categories": categories,
    }


@registry.tool(
    "split_budget",
    "Split a trip budget across stay, food, transport, activities and a buffer, per person and per day.",
    tags=["chat", "voice"],
    total_inr=Param("number", "Total trip budget in rupees", required=True),
    travellers=Param("integer", "Number of people sharing the budget", default=1),
    days=Param("integer", "Trip length in days", default=3),
    style=Param("string", "Travel style", enum=list(BUDGET_SPLITS), default="standard"),
)
async def split_budget(total_inr: float, travellers: int = 1, days: int = 3, style: str = "standard") -> ToolResult:
    plan = split_budget_plan(total_inr, travellers, days, style)
    stay = next(c for c in plan["categories"] if c["category"] == "stay")
    food = next(c for c in plan["categories"] if c["category"] == "food")
    speak = (f"That's about ₹{plan['per_person_per_day_inr']:,} per person per day. "
             f"Keep roughly ₹{stay['total_inr']:,} for stays and ₹{food['per_person_per_day_inr']:,} "
             f"per person per day for food.")
    return ToolResult(data=plan, speak=speak, ui_event="SHOW_BUDGET")
