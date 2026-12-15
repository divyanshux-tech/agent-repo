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
import re
from typing import Optional
from services import gems_service
from services.providers import gems as gems_data
from services.providers import geo, osm, panorama, routing, safety, weather, wikiplaces, wikivoyage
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
    "City bus routes with their route numbers, shown on a map with the nearest stops. Give `to` for the buses "
    "that go directly from one place to another, e.g. 'Charminar se Hitech City kaunsi bus jaati hai'. "
    "Routes come from OpenStreetMap — not a live timetable or live bus positions.",
    tags=["chat", "voice"],
    place=Param("string", "Where the user is or starts, e.g. 'Majestic, Bengaluru'", required=True),
    to=Param("string", "Destination, for direct buses between the two"),
    city=Param("string", "City both places are in, to find the right spots"),
)
async def bus_routes(place: str, to: Optional[str] = None, city: Optional[str] = None) -> ToolResult:
    from services.providers.geo import geocode_poi

    loc = await geocode_poi(place, city)
    dest = await geocode_poi(to, city or place) if to else None

    async def safe(coro, empty):
        try:
            return await coro
        except ProviderUnavailable:
            return empty

    if dest:
        routes, stops, dest_stops = await asyncio.gather(
            safe(osm.bus_routes_between(loc.lat, loc.lon, dest.lat, dest.lon), []),
            safe(osm.bus_stops(loc.lat, loc.lon), []), safe(osm.bus_stops(dest.lat, dest.lon, limit=4), []))
    else:
        routes, stops = await asyncio.gather(safe(osm.bus_routes(loc.lat, loc.lon), []), safe(osm.bus_stops(loc.lat, loc.lon), []))
        dest_stops = []
    lines = await safe(osm.route_lines([r["osm_url"] for r in routes[:3]]), {})
    for r in routes:
        r["line"] = lines.get(r["osm_url"])
    label = lambda r: r.get("route") or r.get("name")  # noqa: E731
    if dest and routes:
        speak = f"Direct buses from {loc.name} to {dest.name}: route " + ", ".join(label(r) for r in routes[:4]) + "."
    elif dest:
        speak = (f"OpenStreetMap shows no direct bus between {loc.name} and {dest.name}; you may need to change, "
                 f"or take an auto or cab.")
    elif routes:
        speak = f"Buses near {loc.name} include routes " + ", ".join(label(r) for r in routes[:4]) + "."
    else:
        speak = f"OpenStreetMap has no city bus routes mapped near {loc.name}."
    if stops:
        speak += f" Nearest stop: {stops[0]['name']}, about {stops[0]['metres']} m away."
    return ToolResult(
        data={"place": loc.to_dict(), "to": dest.to_dict() if dest else None, "routes": routes, "stops": stops,
              "dest_stops": dest_stops, "live": False,
              "note": "Route numbers and stops from OpenStreetMap; timings and live bus positions aren't published openly."},
        speak=speak, ui_event="SHOW_BUS_ROUTES", attribution=[osm.ATTRIBUTION])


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
            return await osm.find_places(kind, loc.lat, loc.lon, radius_m=8000, limit=25)
        except ProviderUnavailable:
            return []

    async def guide_see():
        try:
            g = await wikivoyage.city_guide(place)
            return (g.get("see") or []) + (g.get("do") or []), wikivoyage.attribution(g)
        except ProviderUnavailable:
            return [], None

    async def wiki_quiet():
        # notable enough for a Wikipedia article, but few readers: the quieter places near the famous ones
        pages = await wikiplaces.famous_near(loc.lat, loc.lon, "sightseeing", radius_km=10, limit=60)
        famous_names = {p["name"].lower() for p in pages[:5]}
        quiet = [p for p in pages if p["name"].lower() not in famous_names]
        quiet.sort(key=lambda p: (not p.get("image"), p["views"]))
        return [{"name": p["name"], "lat": p["lat"], "lon": p["lon"], "image": p.get("image"), "wiki": p["wiki"],
                 "distance_km": round(osm._haversine_km(loc.lat, loc.lon, p["lat"], p["lon"]), 1),
                 "why": (p["description"][:1].upper() + p["description"][1:]) if p["description"] else
                        "Off the usual tourist list", "source": "wikipedia"} for p in quiet[:8]]

    viewpoints, attractions, (listings, wv_attr), quiet = await asyncio.gather(
        osm_kind("viewpoint"), osm_kind("attraction"), guide_see(), wiki_quiet())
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
    curated = gems_data.near(loc.lat, loc.lon, state=loc.state, limit=4)
    # places travellers shared on Safar (/hidden-gems) come first: first-hand, with safety and local insights
    try:
        shared = [gems_service.brief(g) for g in
                  await gems_service.near(loc.lat, loc.lon, state=loc.state, radius_km=150, limit=4)]
    except Exception:  # noqa: BLE001  never let the community list break the tool
        shared = []
    seen, unique = set(), []
    for g in shared + curated + quiet[:4] + gems + quiet[4:]:  # shared, hand-picked, quiet notable places, local maps
        if g["name"].lower() not in seen:
            seen.add(g["name"].lower())
            unique.append(g)
    unique = unique[:12]
    speak = (f"Some lesser-known spots around {loc.name}: {_names(unique, 4)}."
             if unique else f"I couldn't find off-the-beaten-path spots mapped around {loc.name}.")
    attribution = (["Hidden gems shared by Safar travellers"] if shared else []) + (
        ([gems_data.ATTRIBUTION] if curated else []) + ([wikiplaces.ATTRIBUTION] if quiet else [])
                   + [osm.ATTRIBUTION] + ([wv_attr] if wv_attr else []))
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
    try:  # what travellers who went there said (Safety & SOS page); never blocks the brief
        community = await gems_service_safety_summary(place, loc.state)
    except Exception:  # noqa: BLE001
        community = None
    if community and community.get("enough") and community.get("overall"):
        speak += f" Travellers on Safar rate it {community['overall']} out of 5 for safety."
    attribution = brief.pop("attribution")
    return ToolResult(data={"place": loc.to_dict(), **brief, "community": community,
                            "page": f"/safety?place={place}"}, speak=speak, ui_event="SHOW_SAFETY",
                      attribution=attribution)


async def gems_service_safety_summary(place: str, state):
    from services import safety_service  # local import: safety_service imports gems_service
    return await safety_service.summary(place=place, state=state, limit=3)


# ── immersive view ───────────────────────────────────────────────────────────
VIEW_WORDS = {"360": "a 360° view", "panorama": "a wide panoramic view", "photo": "a photo view"}


async def _locate(place: str):
    """Where a view request points: a town ("Sasaram") or a landmark ("Rohtas fort ka darwaza").
    None when nothing knows it; find_view then places it from Wikipedia's search."""
    try:
        return await geocode(place)
    except ProviderUnavailable:
        pass
    try:
        return await geo.geocode_poi(place)
    except ProviderUnavailable:
        pass
    # "Rohtas Sasaram Bihar": try the parts, most specific first
    parts = [p.strip() for p in re.split(r",|\s+in\s+|\s+near\s+", place) if p.strip()]
    for part in parts[:3] if len(parts) > 1 else []:
        try:
            return await geocode(part)
        except ProviderUnavailable:
            continue
    return None


async def _view_for(place: str):
    loc = await _locate(place)
    lat, lon = (loc.lat, loc.lon) if loc else (None, None)
    scene = await panorama.find_view(place, lat, lon)
    if scene:
        scene.setdefault("caption", scene.get("name"))
        scene["city"] = loc.name if loc else place
        if not scene.get("state"):
            scene["state"] = loc.state if loc else ""
        if scene.get("lat") is None:
            scene["lat"], scene["lng"] = lat, lon
    return loc, scene


@registry.tool(
    "show_panorama",
    "Open real views of a place in India on screen: 360° images where they exist, plus a real photo of each "
    "famous sight there (named, with what it is). Works for a town, a state or one specific landmark — "
    "'Rohtas fort', 'Sher Shah Suri ka maqbara', 'Kerala backwaters'. Call it again with the specific landmark "
    "when the user asks to see something that isn't among the current views.",
    tags=["chat", "voice"],
    place=PLACE,
)
async def show_panorama(place: str) -> ToolResult:
    _, scene = await _view_for(place)
    if not scene:
        return ToolResult(data={"place": place, "scene": None},
                          speak=f"I couldn't find a real view of {place} to show. I can describe it and show the guide instead.")
    return ToolResult(data={"place": place, "scene": scene, **_tour_facts(scene)},
                      speak=view_summary(scene), ui_event="SHOW_PANORAMA", attribution=[scene["attribution"]])


def view_summary(scene: dict) -> str:
    """'Showing Sasaram: 7 views — 2 full 360°, 5 photos of named sights.' Honest about what is 360."""
    vantages = scene.get("vantages") or [scene]
    n360 = sum(1 for v in vantages if v.get("kind", "360") == "360")
    first = f"Showing {VIEW_WORDS[scene['kind']]} of {scene['name']}"
    if len(vantages) == 1:
        return first + "."
    parts = [f"{n360} full 360°"] if n360 else []
    if len(vantages) - n360:
        parts.append(f"{len(vantages) - n360} photo{'s' if len(vantages) - n360 > 1 else ''} of named sights")
    return f"{first}: {len(vantages)} views — {', '.join(parts)}."


def _tour_facts(scene: Optional[dict]) -> dict:
    """What the guide needs to narrate and move around: view names, where we are, the story."""
    if not scene:
        return {}
    vantages = scene.get("vantages") or []
    views = [v["label"] for v in vantages]
    out = {"showing": scene.get("name"), "view_kind": scene["kind"], "views": views,
           "now_at_view": views[0] if views else None,
           # what each view shows, so "is building ke baare mein batao" has a real answer
           "view_guide": [{"view": v["label"], "kind": v.get("kind", "360"),
                           "about": (v.get("about") or "")[:160]} for v in vantages[:8]]}
    story = scene.get("story")
    if story:
        out["story"] = {k: story.get(k) for k in ("tagline", "intro", "history", "visiting")}
        out["story"]["see_this"] = (story.get("see_this") or [])[:3]
    return out


@registry.tool(
    "switch_view",
    "Move to a different viewpoint inside the immersive view on screen. Many places were captured from several "
    "spots (the Taj from the plinth, the terrace and the charbagh). Say which: a view's name or what it shows, a "
    "position like 'second' or '3', or 'next' / 'previous'. The result says where they are now and lists every "
    "view, so if the one asked for isn't there, offer the ones that are.",
    tags=["voice", "chat"],
    view=Param("string", "Which view: its name ('the charbagh'), a position ('second', '3') or 'next' / 'previous'",
               required=True),
)
async def switch_view(view: str) -> ToolResult:
    # Live voice answers this from the browser itself (see live_gateway); chat just forwards the request.
    return ToolResult(data={"view": view}, speak="Switching the view.", ui_event="SWITCH_VIEW")


@registry.tool(
    "control_view",
    "Move the immersive view on screen when the user asks, e.g. 'thoda left dikhao', 'right mein ghumao', "
    "'upar dekho', 'zoom karo', 'wapas seedha karo'. In street view, 'forward'/'back' walk along the street "
    "('aage chalo', 'peeche jao').",
    tags=["voice", "chat"],
    action=Param("string", "How to move the view", required=True,
                 enum=["left", "right", "up", "down", "zoom_in", "zoom_out", "reset", "pause", "resume",
                       "forward", "back"]),
    degrees=Param("integer", "How far to turn, 15-180 degrees (left/right/up/down only)", default=45),
)
async def control_view(action: str, degrees: int = 45) -> ToolResult:
    degrees = max(10, min(int(degrees or 45), 180))
    return ToolResult(data={"action": action, "degrees": degrees}, speak="Done.", ui_event="CONTROL_VIEW")


def packing_for(low_c: Optional[float], high_c: Optional[float], rain_mm: Optional[float] = None) -> list[str]:
    """What to carry for a month's climate (or this week's forecast)."""
    items = []
    if low_c is not None and low_c <= 0:
        items += ["Heavy down jacket and thermals", "Woollen cap, gloves and warm socks", "Lip balm and moisturiser (dry cold air)"]
    elif low_c is not None and low_c <= 10:
        items += ["Warm jacket or sweater and a fleece layer", "Thermals for the nights"]
    elif low_c is not None and low_c <= 16:
        items += ["A light jacket or hoodie for evenings"]
    if high_c is not None and high_c >= 33:
        items += ["Light cotton clothes", "Sunscreen, cap and sunglasses", "Reusable water bottle and ORS"]
    if rain_mm is not None and rain_mm >= 100:
        items += ["Rain jacket or poncho", "Quick-dry clothes and waterproof shoes"]
    items += ["Comfortable walking shoes", "Power bank", "Basic medicines"]
    return items


@registry.tool(
    "explore_place",
    "Start a live guided tour of a place: opens the immersive view AND returns its guide, top sights, food, "
    "hidden gems, current weather, best months and what to pack. Use this first when the user says they want to "
    "see or visit a place, e.g. 'mujhe Kalpa dekhna hai'.",
    tags=["voice", "chat"],
    place=PLACE,
    month=Param("integer", "Travel month 1-12 if the user mentioned one"),
)
async def explore_place(place: str, month: Optional[int] = None) -> ToolResult:
    async def guide():
        try:
            return await wikivoyage.city_guide(place)
        except ProviderUnavailable:
            return None

    (loc, scene), g = await asyncio.gather(_view_for(place), guide())
    wx = None
    if loc:
        try:
            wx = await weather.forecast(loc.lat, loc.lon, 5)
        except ProviderUnavailable:
            wx = None
    climate = (g or {}).get("climate") or {}
    when = None
    if climate.get("months"):
        idx = (month or __import__("datetime").date.today().month) - 1
        when = climate["months"][max(0, min(idx, 11))]
    if when:
        packing = packing_for(when["low_c"], when["high_c"], when["rain_mm"])
    elif wx and wx["days"]:
        packing = packing_for(min(d["min_c"] for d in wx["days"] if d["min_c"] is not None),
                              max(d["max_c"] for d in wx["days"] if d["max_c"] is not None))
    else:
        packing = []
    brief = {
        "place": loc.to_dict() if loc else {"name": place},
        "guide": {
            "title": g["title"], "url": g["url"], "intro": g.get("intro"),
            "see": (g.get("see") or [])[:6], "do": (g.get("do") or [])[:4], "eat": (g.get("eat") or [])[:5],
            "get_in": (g.get("get_in") or "")[:900], "stay_safe": (g.get("stay_safe") or "")[:500],
            "best_months": climate.get("best_months"),
        } if g else None,
        "weather_now": {"current": wx["current"], "days": wx["days"][:3]} if wx else None,
        "season": {"best_months": climate.get("best_months"), "hot_months": climate.get("hot_months"),
                   "wet_months": climate.get("wet_months"), "travel_month": when} if climate else None,
        "packing": packing,
        "scene": scene,
        **_tour_facts(scene),
    }
    parts = []
    if scene:
        parts.append(view_summary(scene))
    else:
        parts.append(f"No real imagery of {place} to show, so describe it vividly instead.")
    if climate.get("best_months"):
        parts.append(f"Best months: {', '.join(climate['best_months'])}.")
    if wx:
        parts.append(f"Right now {round(wx['current']['temp_c'] or 0) + 0}°C, {wx['current']['condition']}.")
    attribution = [scene["attribution"]] if scene else []
    if g:
        attribution.append(wikivoyage.attribution(g))
    if wx:
        attribution.append(weather.ATTRIBUTION)
    return ToolResult(data=brief, speak=" ".join(parts), ui_event="SHOW_PANORAMA" if scene else "SHOW_GUIDE",
                      attribution=attribution)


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
