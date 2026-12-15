"""
Trip tools that make the guide useful on the ground:

  walk_to          walk through street-level imagery from here to a landmark
  guided_tour      a narrated tour through every viewpoint of a place
  visit_timing     best time of day and year to visit, with sunrise/sunset and crowds
  book_cab         Uber / Ola / Rapido links from A to B (station → hotel) with fare estimates
  show_map         a live map of sights, food, stays and bus stops around a place
  local_culture    festivals, local food, dance, music and crafts of the region
  trip_checklist   a pre-trip checklist: documents, permits, health, packing, apps
  trip_alerts      what could go wrong: weather warnings, train delay, flight status, festival crowds
  open_document    open a ticket, ID or bill from the user's on-device document vault

Nothing here books or pays: cab links open the official apps, and prices are estimates.
"""
from __future__ import annotations

import asyncio
import datetime as dt
import json
import re
from pathlib import Path
from typing import List, Optional
from urllib.parse import urlencode

from services import aviationstack, indian_rail
from services.providers import osm, panorama, routing, weather, wikivoyage
from services.providers.base import ProviderUnavailable, ToolResult, cached, fetch_json, norm
from services.providers.geo import STATES, geocode, geocode_poi
from services.tools.registry import Param, registry

PLACE = Param("string", "City, town or landmark in India", required=True)
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
          "November", "December"]


async def _safe(coro, empty=None):
    try:
        return await coro
    except ProviderUnavailable:
        return empty


def _parse_date(text: Optional[str]) -> Optional[dt.date]:
    if not text:
        return None
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%d %B %Y", "%d %b %Y"):
        try:
            return dt.datetime.strptime(text.strip(), fmt).date()
        except ValueError:
            continue
    return None


# ── state & culture data ─────────────────────────────────────────────────────
_CULTURE_PATH = Path(__file__).resolve().parents[2] / "data" / "culture.json"
_STATE_FIX = {
    "national capital territory of delhi": "delhi", "nct of delhi": "delhi", "new delhi": "delhi",
    "orissa": "odisha", "pondicherry": "puducherry", "jammu & kashmir": "jammu and kashmir",
    "dadra and nagar haveli": "dadra and nagar haveli and daman and diu", "daman and diu":
    "dadra and nagar haveli and daman and diu", "andaman & nicobar islands": "andaman and nicobar islands",
    "uttaranchal": "uttarakhand",
}


def _load_culture() -> dict:
    try:
        return json.loads(_CULTURE_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


CULTURE = _load_culture()


def state_key(state: str, name: str = "") -> Optional[str]:
    for text in (state, name):
        k = norm(text).replace(" state", "")
        k = _STATE_FIX.get(k, k)
        if k in STATES:
            return k
    return None


# ── 1. walk to a landmark in street view ─────────────────────────────────────
async def plan_walk(a_lat: float, a_lon: float, place: str, city: Optional[str] = None) -> dict:
    """Street-level steps from a point to a named place. Used by chat and by live voice (from the open view)."""
    target = await geocode_poi(place, city)
    km = osm._haversine_km(a_lat, a_lon, target.lat, target.lon)
    if km > panorama.WALK_MAX_KM:
        return {"target": target.to_dict(), "km": round(km, 1), "steps": [],
                "too_far": f"{target.name} is {km:.1f} km away — too far to walk in street view. Take an auto or cab."}
    steps = await panorama.walk_path(a_lat, a_lon, target.lat, target.lon)
    return {"target": target.to_dict(), "km": round(km, 2), "steps": steps}


@registry.tool(
    "walk_to",
    "Walk the user through real street-level imagery to a landmark ('Dashashwamedh Ghat tak le chalo'), step by "
    "step, while you describe what passes by. In live voice it starts from where the open street view stands; "
    "in chat give from_place. Only for short walks (under 3 km).",
    tags=["voice", "chat"],
    place=Param("string", "Landmark to walk to", required=True),
    from_place=Param("string", "Where to start (chat only; live voice starts from the open view)"),
    city=Param("string", "City the walk is in"),
)
async def walk_to(place: str, from_place: Optional[str] = None, city: Optional[str] = None) -> ToolResult:
    if not panorama.mapillary_enabled():
        return ToolResult(data={"error": "street_view_not_configured"},
                          speak="Street-level walking isn't switched on in this app yet.")
    if not from_place:
        return ToolResult(data={"need": "from_place"}, speak="Where should we start walking from?")
    start = await geocode_poi(from_place, city)
    plan = await plan_walk(start.lat, start.lon, place, city or from_place)
    if plan.get("too_far"):
        return ToolResult(data=plan, speak=plan["too_far"])
    if len(plan["steps"]) < 2:
        return ToolResult(data=plan, speak=f"Nobody has captured the street between {start.name} and {plan['target']['name']} yet.")
    first = plan["steps"][0]
    scene = {**first, "id": f"walk:{first['mapillary_id']}", "source": "mapillary", "kind": "360",
             "name": f"Walk to {plan['target']['name']}", "city": city or start.name, "street": True,
             "vantages": plan["steps"], "autoplay": 5, "walk": True}
    return ToolResult(
        data={"scene": scene, "showing": scene["name"], "view_kind": "street-level walk", "km": plan["km"],
              "steps": len(plan["steps"]), "views": [s["label"] for s in plan["steps"]]},
        speak=f"Let's walk to {plan['target']['name']}, about {round(plan['km'] * 1000)} metres.",
        ui_event="SHOW_PANORAMA", attribution=[panorama.MAPILLARY_ATTRIBUTION])


# ── 2. guided tour through every viewpoint ───────────────────────────────────
@registry.tool(
    "guided_tour",
    "A narrated tour of a place, like a museum audio guide: opens its views and returns the stops in order with "
    "what to say at each. In live voice: narrate a stop in 2-3 sentences, then call switch_view('next'), until the "
    "last stop. Use for 'tour karao', 'guide me around the Taj'.",
    tags=["voice", "chat"],
    place=PLACE,
)
async def guided_tour(place: str) -> ToolResult:
    from services.tools.companion_tools import surroundings
    from services.tools.guide_tools import _view_for

    loc, scene = await _view_for(place)
    if not scene:
        return ToolResult(data={"place": place, "scene": None},
                          speak=f"I couldn't find views of {place} to tour. I can describe it instead.")
    vantages = scene.get("vantages") or [scene]
    story = scene.get("story") or {}
    notes = story.get("see_this") or []
    nearby = []
    if scene.get("lat") is not None:
        nearby = (await _safe(surroundings(scene["lat"], scene["lng"]), {})).get("around", [])[:6]
    stops = []
    for i, v in enumerate(vantages):
        note = notes[i] if i < len(notes) else None
        about = (v.get("about") or "")[:300] or None
        stops.append({"stop": i + 1, "view": v.get("label") or f"View {i + 1}", "kind": v.get("kind", "360"),
                      "say": (f"{note['title']}: {note['detail']}" if note else about)})
    scene = {**scene, "autoplay": 18, "tour": True}
    return ToolResult(
        data={"scene": scene, "showing": scene["name"], "stops": stops, "story": {k: story.get(k) for k in ("intro", "history")},
              "nearby": nearby, "views": [s["view"] for s in stops], "now_at_view": stops[0]["view"]},
        speak=f"Starting a guided tour of {scene['name']}: {len(stops)} stop{'s' if len(stops) > 1 else ''}.",
        ui_event="SHOW_PANORAMA", attribution=[scene["attribution"]])


# ── 3. best time to visit ────────────────────────────────────────────────────
TIME_TIPS = [
    (r"temple|mandir|math\b|gurudwara|gurdwara|dargah|mosque|masjid|church|basilica|monastery|gompa",
     "Go early, near opening or the morning aarti/prayer: cooler, calmer, and the rituals are worth seeing. "
     "Evening aarti is the other magic hour. Dress modestly; footwear off."),
    (r"ghat", "Sunrise boat ride for the light and bathing rituals; come back for the evening aarti."),
    (r"fort|palace|mahal|qila|garh", "Be there at opening time before tour groups, or the last two hours for golden light."),
    (r"tomb|maqbara|taj|minar|monument|stupa|ruins|caves?",
     "Opening time for empty frames and soft light; avoid midday glare and Friday closures where they apply."),
    (r"beach|island|coast", "Early morning for a quiet beach; sunset for colour. Avoid the midday sun."),
    (r"lake|sagar|sarovar|tal\b", "Sunrise for still water and reflections; sunset boat rides."),
    (r"garden|bagh|park", "Morning, when it's cool and the gardens are watered."),
    (r"national park|sanctuary|reserve|safari|wildlife", "Book the first morning safari: animals move most at dawn and dusk."),
    (r"museum|gallery", "Weekday mornings; most museums close one day a week (often Monday)."),
    (r"market|bazaar|chowk", "Late afternoon into evening, when stalls are busy and street food is fresh."),
    (r"peak|point|top|viewpoint|hill|pass|valley", "Sunrise for clear mountain views; clouds often build after noon."),
]


async def sun_and_height(lat: float, lon: float, day: Optional[dt.date] = None) -> dict:
    day = day or dt.date.today()
    if (day - dt.date.today()).days > 15 or day < dt.date.today():
        day = dt.date.today()

    async def load():
        data = await fetch_json(weather.FORECAST, params={
            "latitude": lat, "longitude": lon, "timezone": "auto", "daily": "sunrise,sunset",
            "start_date": day.isoformat(), "end_date": day.isoformat()}, provider="open-meteo")
        d = data.get("daily") or {}
        fmt = lambda s: s[-5:] if s else None  # noqa: E731
        return {"date": day.isoformat(), "sunrise": fmt((d.get("sunrise") or [None])[0]),
                "sunset": fmt((d.get("sunset") or [None])[0]), "elevation_m": data.get("elevation")}

    return await cached(f"sun:{round(lat, 2)}:{round(lon, 2)}:{day}", 12 * 3600, load)


def _festivals_in(state: Optional[str], month: int) -> List[dict]:
    if not state:
        return []
    return [f for f in (CULTURE.get(state) or {}).get("festivals", []) if month in f.get("months", []) and len(f["months"]) < 12]


@registry.tool(
    "visit_timing",
    "Best time to visit a place: time of day (sunrise, aarti, golden hour, opening time), sunrise and sunset "
    "times, the best months, and when it's crowded (weekends, festivals). Use for 'kab jaana chahiye', "
    "'best time to see', or while showing a place.",
    tags=["voice", "chat"],
    place=PLACE,
    city=Param("string", "City it is in, if the place is a landmark"),
    date=Param("string", "Visit date YYYY-MM-DD, if known"),
)
async def visit_timing(place: str, city: Optional[str] = None, date: Optional[str] = None) -> ToolResult:
    day = _parse_date(date) or dt.date.today()
    loc = await geocode_poi(place, city)

    async def guide():
        for name in filter(None, (city, place)):
            g = await _safe(wikivoyage.city_guide(name))
            if g and g.get("climate"):
                return g
        return None

    async def hours():
        items = await _safe(osm.find_places("attraction", loc.lat, loc.lon, radius_m=400, limit=10), [])
        items += await _safe(osm.find_places("temple", loc.lat, loc.lon, radius_m=300, limit=5), [])
        words = set(norm(place).split()) - {"the", "of", "temple", "fort"}
        best = next((i for i in items if i.get("opening_hours") and words & set(norm(i["name"]).split())), None)
        return best.get("opening_hours") if best else None

    sun, g, opening = await asyncio.gather(_safe(sun_and_height(loc.lat, loc.lon, day), {}), guide(), hours())
    text = f"{place} {loc.name}"
    tip = next((t for rx, t in TIME_TIPS if re.search(rx, text, re.I)),
               "Mornings are cooler and calmer; late afternoon gives the best light.")
    climate = (g or {}).get("climate") or {}
    state = state_key(loc.state)
    fests = _festivals_in(state, day.month)
    crowd = ["Weekends and public holidays are busiest; go on a weekday if you can."]
    if fests:
        crowd.append(f"{MONTHS[day.month - 1]} has {', '.join(f['name'] for f in fests[:3])} — expect crowds and "
                     f"higher prices around those dates (festival dates shift each year).")
    if climate.get("best_months") and MONTHS[day.month - 1] in climate["best_months"]:
        crowd.append(f"{MONTHS[day.month - 1]} is peak season here; book stays early.")
    data = {"place": loc.to_dict(), "date": day.isoformat(), "time_of_day": tip, "sun": sun,
            "opening_hours": opening, "best_months": climate.get("best_months"), "hot_months": climate.get("hot_months"),
            "wet_months": climate.get("wet_months"), "crowds": crowd, "festivals": fests}
    speak = tip.split(":")[0].split(";")[0] + "."
    if sun.get("sunrise"):
        speak += f" Sunrise is at {sun['sunrise']} and sunset at {sun['sunset']}."
    if climate.get("best_months"):
        speak += f" Best months: {', '.join(climate['best_months'][:4])}."
    attribution = [weather.ATTRIBUTION] + ([wikivoyage.attribution(g)] if g else []) + ([osm.ATTRIBUTION] if opening else [])
    return ToolResult(data=data, speak=speak, ui_event="SHOW_TIMING", attribution=attribution)


# ── 4. cab links ─────────────────────────────────────────────────────────────
# Typical fares in INR: (base, per km) low and high. Real prices depend on surge, city and time.
CAB_BANDS = [
    ("Bike taxi", (20, 6), (30, 9), 1),
    ("Auto", (30, 14), (40, 20), 3),
    ("Cab · mini / hatchback", (60, 14), (90, 20), 4),
    ("Cab · sedan", (80, 17), (110, 24), 4),
    ("Cab · SUV", (100, 22), (150, 30), 6),
]
NAMMA_YATRI_CITIES = {"bengaluru", "bangalore", "mysuru", "mysore", "chennai", "kochi", "hyderabad", "delhi"}


def cab_links(a: dict, b: dict, city: str = "") -> List[dict]:
    """Links that open each app with pickup and drop filled in (where the app supports it)."""
    uber = "https://m.uber.com/ul/?" + urlencode({
        "action": "setPickup",
        "pickup[latitude]": a["lat"], "pickup[longitude]": a["lon"], "pickup[nickname]": a["name"],
        "dropoff[latitude]": b["lat"], "dropoff[longitude]": b["lon"], "dropoff[nickname]": b["name"]})
    ola = "https://book.olacabs.com/?" + urlencode({
        "serviceType": "p2p", "lat": a["lat"], "lng": a["lon"], "pickup_name": a["name"],
        "drop_lat": b["lat"], "drop_lng": b["lon"], "drop_name": b["name"]})
    maps = "https://www.google.com/maps/dir/?" + urlencode({
        "api": 1, "origin": f"{a['lat']},{a['lon']}", "destination": f"{b['lat']},{b['lon']}", "travelmode": "driving"})
    links = [
        {"site": "Uber", "url": uber, "prefilled": True},
        {"site": "Ola", "url": ola, "prefilled": True},
        {"site": "Rapido", "url": "https://www.rapido.bike/", "prefilled": False,
         "note": "Bike taxi & auto; enter the places in the app"},
    ]
    if norm(city).split(",")[0] in NAMMA_YATRI_CITIES:
        links.append({"site": "Namma Yatri", "url": "https://nammayatri.in/", "prefilled": False,
                      "note": "Zero-commission autos; enter the places in the app"})
    links.append({"site": "Google Maps", "url": maps, "prefilled": True})
    return links


@registry.tool(
    "book_cab",
    "Get a cab, auto or bike taxi from one place to another, e.g. station to hotel: opens Uber and Ola with "
    "pickup and drop already filled in, plus Rapido, with the distance, time and typical fare for each kind of ride. "
    "Ask for the hotel's name if the user hasn't said it. You don't book or pay; the user confirms in the app.",
    tags=["voice", "chat"],
    pickup=Param("string", "Pickup, e.g. 'New Delhi railway station' or 'Goa airport'", required=True),
    drop=Param("string", "Drop, e.g. the hotel's name and area", required=True),
    city=Param("string", "City, to find the right station/hotel"),
)
async def book_cab(pickup: str, drop: str, city: Optional[str] = None) -> ToolResult:
    a, b = await asyncio.gather(geocode_poi(pickup, city), geocode_poi(drop, city or pickup))
    road = await _safe(routing.drive_route(a.lat, a.lon, b.lat, b.lon))
    km = road["distance_km"] if road else round(osm._haversine_km(a.lat, a.lon, b.lat, b.lon) * 1.3, 1)
    minutes = road["duration_min"] if road else round(km / 22 * 60 + 5)
    rides = []
    for name, lo, hi, seats in CAB_BANDS:
        if name == "Bike taxi" and km > 25:
            continue
        if name == "Auto" and km > 40:
            continue
        rides.append({"ride": name, "seats": seats,
                      "fare_inr": [int(round(lo[0] + lo[1] * km, -1)), int(round(hi[0] + hi[1] * km, -1))], "estimate": True})
    pick, dropd = {"name": a.name, "lat": a.lat, "lon": a.lon}, {"name": b.name, "lat": b.lat, "lon": b.lon}
    tips = []
    if re.search(r"station|junction|railway|airport|terminal|bus stand|isbt", pickup, re.I):
        tips.append("At big stations and airports, walk to the marked app-cab pickup zone, or use the prepaid taxi booth.")
    tips.append("Match the number plate and driver photo before you get in; share the trip with someone.")
    cheapest = rides[0] if rides else None
    speak = (f"{a.name} to {b.name} is about {km:.0f} km, around {minutes} minutes by road."
             + (f" A {cheapest['ride'].lower()} usually costs ₹{int(cheapest['fare_inr'][0])}–{int(cheapest['fare_inr'][1])}." if cheapest else "")
             + " Tap Uber or Ola on screen — pickup and drop are already filled in.")
    return ToolResult(
        data={"pickup": pick, "drop": dropd, "distance_km": km, "minutes": minutes, "rides": rides,
              "links": cab_links(pick, dropd, city or ""), "tips": tips,
              "line": [[p[1], p[0]] for p in ((road or {}).get("geometry") or {}).get("coordinates", [])][::3] or None,
              "note": "Fares are typical ranges, not live prices; surge and night charges apply."},
        speak=speak, ui_event="SHOW_CAB", attribution=[routing.ATTRIBUTION])


# ── 5. live map ──────────────────────────────────────────────────────────────
MAP_LAYERS = {"sights": "attraction", "food": "food", "stays": "stay", "temples": "temple", "atm": "atm",
              "hospital": "hospital", "police": "police", "bus": "bus_stop", "metro": "railway_station"}


@registry.tool(
    "show_map",
    "Show a live map of a place with sights, food, stays, bus stops and more as pins; the user can see their own "
    "location on it. Use for 'map dikhao', 'what's near my hotel on a map', 'where are the ATMs'.",
    tags=["voice", "chat"],
    place=PLACE,
    layers=Param("string", "Comma-separated: sights, food, stays, temples, atm, hospital, police, bus, metro",
                 default="sights,food,stays"),
    city=Param("string", "City, if place is a hotel or landmark"),
)
async def show_map(place: str, layers: str = "sights,food,stays", city: Optional[str] = None) -> ToolResult:
    loc = await geocode_poi(place, city)
    wanted = [w.strip() for w in layers.split(",") if w.strip() in MAP_LAYERS][:5] or ["sights", "food", "stays"]
    radius = 2500

    async def layer(name):
        if name == "bus":
            items = await _safe(osm.bus_stops(loc.lat, loc.lon, radius_m=min(radius, 1200), limit=15), [])
            return [{"name": s["name"], "lat": s["lat"], "lon": s["lon"], "layer": name} for s in items]
        items = await _safe(osm.find_places(MAP_LAYERS[name], loc.lat, loc.lon, radius_m=radius, limit=15), [])
        return [{"name": p["name"], "lat": p["lat"], "lon": p["lon"], "layer": name,
                 "info": " · ".join(x for x in [p.get("type_label"), p.get("cuisine"), p.get("opening_hours")] if x)}
                for p in items]

    groups = await asyncio.gather(*(layer(n) for n in wanted))
    pins = [p for g in groups for p in g]
    counts = {n: len(g) for n, g in zip(wanted, groups)}
    speak = (f"Here's a map around {loc.name} with " + ", ".join(f"{c} {n}" for n, c in counts.items() if c) + ". "
             "Tap 'my location' to see where you are." if pins else f"OpenStreetMap has little mapped around {loc.name}.")
    return ToolResult(data={"center": {"name": loc.name, "lat": loc.lat, "lon": loc.lon}, "layers": wanted,
                            "pins": pins, "counts": counts},
                      speak=speak, ui_event="SHOW_MAP", attribution=[osm.ATTRIBUTION])


# ── 6. culture: festivals, food, dance, music, crafts ────────────────────────
@registry.tool(
    "local_culture",
    "The culture of a place's region: festivals (and which fall in the travel month), local dishes to try, dance "
    "forms, music and crafts, plus things to do. Use for 'yahan ka khana kya famous hai', 'koi festival hai?', "
    "'Kerala ka dance form', 'what should I experience'.",
    tags=["voice", "chat"],
    place=PLACE,
    month=Param("integer", "Travel month 1-12, if known"),
    focus=Param("string", "Only one part", enum=["all", "festivals", "food", "arts", "activities"], default="all"),
)
async def local_culture(place: str, month: Optional[int] = None, focus: str = "all") -> ToolResult:
    loc = await geocode(place)
    state = state_key(loc.state, loc.name)
    info = CULTURE.get(state or "")
    month = month if month and 1 <= month <= 12 else dt.date.today().month
    g = await _safe(wikivoyage.city_guide(place)) if focus in ("all", "activities") else None
    activities = [{"name": d.get("name"), "what": (d.get("description") or "")[:220]} for d in (g or {}).get("do", [])[:8] if d.get("name")]
    if not info and not activities:
        return ToolResult(data={"place": loc.to_dict(), "state": state},
                          speak=f"I don't have culture notes for {loc.name} yet.")
    info = info or {}
    festivals = [{**f, "this_month": month in f.get("months", []), "months_named": [MONTHS[m - 1][:3] for m in f.get("months", [])]}
                 for f in info.get("festivals", [])]
    festivals.sort(key=lambda f: (not f["this_month"], min((m - month) % 12 for m in f.get("months", [month]))))
    data = {"place": loc.to_dict(), "state": (state or "").title(), "month": MONTHS[month - 1], "focus": focus,
            "festivals": festivals if focus in ("all", "festivals") else [],
            "food": info.get("cuisine", []) if focus in ("all", "food") else [],
            "arts": info.get("arts", []) if focus in ("all", "arts") else [],
            "activities": activities}
    parts = []
    now = [f["name"] for f in festivals if f["this_month"]]
    if data["festivals"]:
        parts.append(f"In {MONTHS[month - 1]}: {', '.join(now[:2])}." if now else
                     f"No big festival in {MONTHS[month - 1]}; the next is {festivals[0]['name']}.")
    if data["food"]:
        parts.append(f"Must-try food: {', '.join(d['dish'] for d in data['food'][:3])}.")
    dances = [a["name"] for a in data["arts"] if a.get("kind") == "dance"]
    if dances:
        parts.append(f"Dance: {', '.join(dances[:2])}.")
    attribution = ["Culture notes: Safar travel desk — festival dates vary each year"] + ([wikivoyage.attribution(g)] if g else [])
    return ToolResult(data=data, speak=" ".join(parts) or f"Here's what to experience around {loc.name}.",
                      ui_event="SHOW_CULTURE", attribution=attribution)


# ── 7. pre-trip checklist ────────────────────────────────────────────────────
PERMITS = {
    "arunachal pradesh": "Inner Line Permit (ILP) for Indian citizens — apply online (eILP) before you go.",
    "nagaland": "Inner Line Permit (ILP) — apply online on the Nagaland ILP portal.",
    "mizoram": "Inner Line Permit (ILP) — online, or at Lengpui airport on arrival.",
    "manipur": "Inner Line Permit (ILP) — apply online on the Manipur ILP portal.",
    "lakshadweep": "Entry permit from the Lakshadweep administration (usually arranged with your package or ship ticket).",
    "sikkim": "Permits for Nathu La, Tsomgo and North Sikkim (Gurudongmar, Yumthang) — arranged through a registered tour operator.",
    "ladakh": "No Inner Line Permit for Indians, but register online and pay the environment fee for Nubra, Pangong and Tso Moriri.",
    "andaman and nicobar islands": "No permit needed for Port Blair, Havelock (Swaraj Dweep) or Neil; tribal reserves are off-limits.",
}
PLACE_PERMITS = [
    (r"kedarnath|badrinath|gangotri|yamunotri|char ?dham", "Char Dham yatra registration (Uttarakhand tourism portal) — mandatory, carry the QR slip."),
    (r"amarnath", "Amarnath Yatra registration and the compulsory health certificate (CHC)."),
    (r"rohtang", "Rohtang Pass permit for vehicles — online, limited per day; closed on Tuesdays."),
    (r"vaishno", "Vaishno Devi yatra registration (RFID card) — online or at Katra."),
    (r"tirupati|tirumala", "Book the darshan slot (TTD) online in advance."),
    (r"sabarimala", "Book a virtual-queue slot online before you go."),
]


@registry.tool(
    "trip_checklist",
    "A pre-trip checklist the user can tick off: documents and permits (ILP, Char Dham registration…), health "
    "(altitude), packing for the weather of that month, money, apps and things to do before leaving.",
    tags=["voice", "chat"],
    destination=PLACE,
    start_date=Param("string", "Start date YYYY-MM-DD, if known"),
    days=Param("integer", "Trip length in days", default=4),
    transport=Param("string", "How they travel there", enum=["flight", "train", "bus", "car", "mixed"], default="mixed"),
    travellers=Param("string", "Who is going", enum=["solo", "couple", "friends", "family_kids", "family_elders"], default="friends"),
)
async def trip_checklist(destination: str, start_date: Optional[str] = None, days: int = 4,
                         transport: str = "mixed", travellers: str = "friends") -> ToolResult:
    from services.tools.guide_tools import packing_for

    loc = await geocode(destination)
    start = _parse_date(start_date)
    month = (start or dt.date.today()).month
    state = state_key(loc.state, loc.name)
    g, sun = await asyncio.gather(_safe(wikivoyage.city_guide(destination)), _safe(sun_and_height(loc.lat, loc.lon), {}))
    climate = (g or {}).get("climate") or {}
    months = climate.get("months") or []
    when = months[month - 1] if len(months) >= month else None
    elevation = (sun or {}).get("elevation_m") or 0

    docs = ["Govt photo ID (Aadhaar / driving licence / passport) — originals, plus copies in the vault",
            "Tickets and hotel bookings, saved offline"]
    if transport in ("flight", "mixed"):
        docs.append("Flight: web check-in (opens 24–48 h before); Digi Yatra for faster airport entry")
    if transport in ("train", "mixed"):
        docs.append("Train: check PNR after the chart is prepared (about 8 hours before departure)")
    if transport == "car":
        docs += ["Driving licence, RC, insurance and PUC certificate", "FASTag recharged"]
    if state in PERMITS:
        docs.append(PERMITS[state])
    for rx, text in PLACE_PERMITS:
        if re.search(rx, destination, re.I):
            docs.append(text)

    health = ["Basic medicines: fever, stomach, motion sickness, ORS, band-aids", "Any prescription medicines for the whole trip"]
    if elevation >= 2500:
        health += [f"High altitude (~{int(elevation)} m): rest the first day, drink water, no alcohol; "
                   "ask a doctor about Diamox", "Know the signs of altitude sickness: headache, nausea, breathlessness — descend if it worsens"]
    if travellers == "family_kids":
        health.append("Kids: snacks, wet wipes, a favourite toy, their own medicines")
    if travellers == "family_elders":
        health.append("Elders: medicines with prescriptions, a seat/wheelchair request at stations and airports")

    if when:
        packing = packing_for(when["low_c"], when["high_c"], when["rain_mm"])
    else:
        wx = await _safe(weather.forecast(loc.lat, loc.lon, 7))
        packing = packing_for(min((d["min_c"] for d in wx["days"] if d["min_c"] is not None), default=None),
                              max((d["max_c"] for d in wx["days"] if d["max_c"] is not None), default=None)) if wx else packing_for(None, None)
    if month in (6, 7, 8, 9) and (elevation >= 1000 or state in ("himachal pradesh", "uttarakhand", "sikkim", "kerala", "goa")):
        packing.append("Monsoon: check road and landslide updates each morning; keep a buffer day")

    remote = elevation >= 2500 or state in ("arunachal pradesh", "nagaland", "mizoram", "manipur", "ladakh", "lakshadweep",
                                            "andaman and nicobar islands", "sikkim")
    money = ["UPI works almost everywhere; keep ₹2,000–3,000 cash for small shops and autos"]
    if remote:
        money.append("ATMs and mobile network are patchy here — carry more cash; BSNL/Jio work best in the hills")
    apps = ["Offline Google Maps of the area", "Your airline / IRCTC app", "112 India app for emergencies"]
    before = ["Share the itinerary with family", "Save emergency numbers: 112 (all), 1363 (tourist helpline)",
              "Plan the station/airport-to-hotel ride (ask me to get a cab)"]
    if travellers == "solo":
        before.append("Share live location with someone you trust for the trip")

    sections = [{"title": "Documents & permits", "items": docs}, {"title": "Health", "items": health},
                {"title": "Packing", "items": packing}, {"title": "Money", "items": money},
                {"title": "Apps", "items": apps}, {"title": "Before you leave", "items": before}]
    for s in sections:
        s["items"] = [{"id": re.sub(r"[^a-z0-9]+", "-", i.lower())[:48], "text": i} for i in dict.fromkeys(s["items"])]
    must = [d for d in docs if "permit" in d.lower() or "registration" in d.lower()]
    speak = (f"Here's your checklist for {loc.name}. " + (f"Important: {must[0]} " if must else "")
             + "Tick things off on screen as you go.")
    attribution = ([wikivoyage.attribution(g)] if g else []) + [weather.ATTRIBUTION]
    return ToolResult(data={"destination": loc.name, "state": (state or "").title(), "month": MONTHS[month - 1],
                            "days": days, "elevation_m": elevation, "sections": sections},
                      speak=speak, ui_event="SHOW_CHECKLIST", attribution=attribution)


# ── 8. alerts ────────────────────────────────────────────────────────────────
async def weather_alerts(lat: float, lon: float, start: dt.date, days: int) -> List[dict]:
    """Severe weather on the trip days, from the 16-day forecast."""
    horizon = dt.date.today() + dt.timedelta(days=15)
    if start > horizon:
        return []
    data = await fetch_json(weather.FORECAST, params={
        "latitude": lat, "longitude": lon, "timezone": "auto", "forecast_days": 16,
        "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max"},
        provider="open-meteo")
    d = data.get("daily") or {}
    end = start + dt.timedelta(days=max(1, days) - 1)
    out = []
    for i, day in enumerate(d.get("time") or []):
        date = dt.date.fromisoformat(day)
        if not (start <= date <= end):
            continue
        pick = lambda k: (d.get(k) or [None] * (i + 1))[i]  # noqa: E731
        code, hi, lo, rain, gust = (pick("weather_code"), pick("temperature_2m_max"), pick("temperature_2m_min"),
                                    pick("precipitation_sum"), pick("wind_gusts_10m_max"))
        if code in (95, 96, 99):
            out.append({"date": day, "level": "warning", "what": "Thunderstorms forecast — avoid treks, boats and open hilltops in the afternoon."})
        if rain is not None and rain >= 50:
            out.append({"date": day, "level": "warning", "what": f"Heavy rain ({rain:.0f} mm) — roads in hills may close; keep a buffer."})
        if hi is not None and hi >= 40:
            out.append({"date": day, "level": "warning", "what": f"Heatwave ({hi:.0f}°C) — sightsee early morning and evening, carry ORS."})
        if lo is not None and lo <= -5:
            out.append({"date": day, "level": "warning", "what": f"Severe cold ({lo:.0f}°C at night) — thermals and heated stays."})
        elif code in (71, 73, 75, 85, 86):
            out.append({"date": day, "level": "info", "what": "Snowfall expected — passes can close; check road status."})
        if gust is not None and gust >= 60:
            out.append({"date": day, "level": "warning", "what": f"Strong winds ({gust:.0f} km/h gusts) — ferries and ropeways may stop."})
    return out


@registry.tool(
    "trip_alerts",
    "Check what could disrupt a trip: severe weather on the travel dates, a train's live running status and delay, "
    "a flight's status/gate, and festival crowds. Use before departure or when asked 'koi problem toh nahi?', "
    "'meri train late hai kya?', 'flight on time hai?'.",
    tags=["voice", "chat"],
    place=Param("string", "Destination or where they are"),
    date=Param("string", "Travel date YYYY-MM-DD (default today)"),
    days=Param("integer", "Trip length in days", default=3),
    train_number=Param("string", "5-digit train number, for live running status"),
    train_started=Param("integer", "For a train: 0 if it started today, 1 if yesterday, 2 if two days ago", default=0),
    flight_number=Param("string", "Flight number like 6E2134, for today's status"),
)
async def trip_alerts(place: Optional[str] = None, date: Optional[str] = None, days: int = 3,
                      train_number: Optional[str] = None, train_started: int = 0,
                      flight_number: Optional[str] = None) -> ToolResult:
    if not (place or train_number or flight_number):
        return ToolResult(data={"need": "place, train_number or flight_number"},
                          speak="Tell me where you're going, or your train or flight number.")
    start = _parse_date(date) or dt.date.today()

    async def wx():
        if not place:
            return None, []
        loc = await geocode(place)
        return loc, await _safe(weather_alerts(loc.lat, loc.lon, start, days), [])

    async def train():
        return await indian_rail.live_status(train_number, train_started) if train_number else None

    async def flight():
        return await aviationstack.flight_status(flight_number) if flight_number else None

    (loc, weather_list), t, f = await asyncio.gather(wx(), train(), flight())
    alerts = list(weather_list)
    if loc:
        for fest in _festivals_in(state_key(loc.state, loc.name), start.month):
            alerts.append({"date": None, "level": "info",
                           "what": f"{fest['name']} falls around this month — bigger crowds and prices; confirm the exact dates."})
    beyond = loc is not None and start > dt.date.today() + dt.timedelta(days=15)
    speak_parts = []
    if t and not t.get("error"):
        late = t.get("delay_min")
        speak_parts.append(f"Train {t['train_number']} {t.get('train_name') or ''} is "
                           + (f"running {late} minutes late" if late else "running on time") + (f", near {t['at']}" if t.get("at") else "") + ".")
    elif t:
        speak_parts.append(f"I couldn't get the train's live status ({t['error']}).")
    if f and not f.get("error"):
        speak_parts.append(f"Flight {f['flight']} is {f.get('status') or 'scheduled'}"
                           + (f", delayed {f['delay_min']} minutes" if f.get("delay_min") else "")
                           + (f", gate {f['gate']}" if f.get("gate") else "") + ".")
    elif f:
        speak_parts.append(f"I couldn't get the flight status ({f['error']}).")
    warnings = [a for a in alerts if a["level"] == "warning"]
    if loc:
        if warnings:
            speak_parts.append(f"Weather warning for {loc.name}: {warnings[0]['what']}")
        elif beyond:
            speak_parts.append("The trip is more than two weeks away, so there's no reliable forecast yet — ask me again closer to the date.")
        else:
            speak_parts.append(f"No severe weather expected in {loc.name} on your dates.")
    attribution = [weather.ATTRIBUTION] if loc else []
    if t and not t.get("error"):
        attribution.append("Train status: IRCTC API via RapidAPI")
    if f and not f.get("error"):
        attribution.append("Flight status: aviationstack")
    return ToolResult(data={"place": loc.to_dict() if loc else None, "from": start.isoformat(), "days": days,
                            "alerts": alerts, "train": t, "flight": f, "forecast_too_far": beyond},
                      speak=" ".join(speak_parts), ui_event="SHOW_ALERTS", attribution=attribution)


# ── 9. document vault ────────────────────────────────────────────────────────
@registry.tool(
    "open_document",
    "Open one of the user's saved documents (ticket, boarding pass, ID, passport, hotel booking, bill, insurance) "
    "from their document vault on this device, e.g. 'meri train ticket dikhao'. Never read ID or passport numbers aloud.",
    tags=["voice", "chat"],
    query=Param("string", "What to open, e.g. 'train ticket', 'passport', 'hotel booking Goa'", required=True),
)
async def open_document(query: str) -> ToolResult:
    # The vault lives only in the user's browser (encrypted); the page finds and opens the file.
    return ToolResult(data={"query": query}, speak="Opening it from your vault.", ui_event="OPEN_DOCUMENT")
