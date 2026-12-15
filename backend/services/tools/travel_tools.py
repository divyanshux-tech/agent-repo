"""
Transport, itinerary and booking tools.

Flights: Aviationstack schedules (free key) with price-band fares — fares
are estimates, labelled so. Trains: RapidAPI Indian Rail (free key).
Booking: no free API can issue tickets, so `prepare_booking` builds a
booking draft plus deep links that open the real booking site pre-filled.
"""
from __future__ import annotations

import logging
from datetime import date, datetime, timedelta
from typing import Optional
from urllib.parse import quote, urlencode

from services.providers.base import ToolResult
from services.tools.registry import Param, registry

logger = logging.getLogger(__name__)

DATE = Param("string", "Travel date as YYYY-MM-DD (resolve words like 'next Friday' to a date first)")


def _parse_date(value: Optional[str]) -> datetime:
    if value:
        try:
            return datetime.fromisoformat(value[:10])
        except ValueError:
            pass
    return datetime.now() + timedelta(days=7)


async def _search(origin: str, destination: str, when: datetime, travellers: int):
    from agents.travel import run_travel_agent
    return await run_travel_agent(from_code=origin, to_code=destination, date=when, travellers=travellers,
                                  allow_sample=False)


def _fare_estimate(origin: str, destination: str) -> Optional[tuple[int, int]]:
    """Typical one-way economy band for a route, from our price-band table."""
    try:
        from agents.travel import get_flight_price
        from services.stations import find_by_city
        a, b = find_by_city(origin), find_by_city(destination)
        if not (a and b and a.iata and b.iata):
            return None
        base = get_flight_price(a.iata, b.iata)
        return int(round(base * 0.8, -2)), int(round(base * 1.5, -2))
    except Exception:
        return None


def _fmt_dur(minutes: int) -> str:
    h, m = divmod(int(minutes or 0), 60)
    return f"{h}h {m:02d}m" if h else f"{m}m"


@registry.tool(
    "search_flights",
    "Flights between two Indian cities on a date, cheapest and fastest first. Fares are estimated "
    "price bands unless marked live.",
    tags=["chat", "voice"],
    origin=Param("string", "Departure city or airport code, e.g. Delhi or DEL", required=True),
    destination=Param("string", "Arrival city or airport code", required=True),
    date=DATE,
    travellers=Param("integer", "Number of passengers", default=1),
)
async def search_flights(origin: str, destination: str, date: Optional[str] = None, travellers: int = 1) -> ToolResult:
    when = _parse_date(date)
    try:
        res = await _search(origin, destination, when, travellers)
    except ValueError as exc:
        return ToolResult(data={"error": "unknown_city", "detail": str(exc)}, speak=str(exc))
    flights = [c.model_dump(mode="json") for c in res.candidates if c.type == "flight"]
    flights.sort(key=lambda f: f["price_inr"])
    for f in flights:
        f["fare_estimated"] = True
    links = booking_links("flight", origin, destination, when.date().isoformat(), travellers)
    live_down = "live_flights_unavailable" in res.warnings
    estimate = None
    if not flights and live_down:
        estimate = _fare_estimate(origin, destination)
    if flights:
        cheap = flights[0]
        fast = min(flights, key=lambda f: f["duration_minutes"])
        speak = (f"I found {len(flights)} flights. Cheapest is {cheap.get('flight_number') or cheap.get('carrier')} "
                 f"at around ₹{cheap['price_inr']:,}; fastest takes {_fmt_dur(fast['duration_minutes'])}.")
    elif estimate:
        speak = (f"I can't see live flight schedules right now. One-way economy on this route usually costs around "
                 f"₹{estimate[0]:,}–{estimate[1]:,}; the booking links show today's real fares.")
    else:
        speak = f"I couldn't find scheduled flights from {origin} to {destination} for that date."
    return ToolResult(
        data={"origin": origin, "destination": destination, "date": when.date().isoformat(),
              "travellers": travellers, "flights": flights, "live": not live_down,
              "fare_estimate_inr": list(estimate) if estimate else None, "book": links},
        speak=speak, ui_event="SHOW_FLIGHTS", attribution=["Schedules: Aviationstack"],
    )


@registry.tool(
    "search_trains",
    "Trains between two Indian cities on a date with classes, fares and availability.",
    tags=["chat", "voice"],
    origin=Param("string", "From city or station code, e.g. Delhi or NDLS", required=True),
    destination=Param("string", "To city or station code", required=True),
    date=DATE,
    travellers=Param("integer", "Number of passengers", default=1),
)
async def search_trains(origin: str, destination: str, date: Optional[str] = None, travellers: int = 1) -> ToolResult:
    when = _parse_date(date)
    try:
        res = await _search(origin, destination, when, travellers)
    except ValueError as exc:
        return ToolResult(data={"error": "unknown_city", "detail": str(exc)}, speak=str(exc))
    trains = [c.model_dump(mode="json") for c in res.candidates if c.type == "train"]
    trains.sort(key=lambda t: t["duration_minutes"])
    links = booking_links("train", origin, destination, when.date().isoformat(), travellers)
    if trains:
        t = trains[0]
        cheapest = min(trains, key=lambda x: x["price_inr"])
        speak = (f"There are {len(trains)} trains. Fastest is {t.get('train_name')} ({t.get('train_number')}), "
                 f"{_fmt_dur(t['duration_minutes'])}; fares start around ₹{cheapest['price_inr']:,} "
                 f"(an estimate — IRCTC shows the exact fare and seats).")
    elif "live_trains_unavailable" in res.warnings:
        speak = ("I can't reach live train data right now, so I won't guess train numbers. "
                 "IRCTC will show every train and seat availability for this route.")
    else:
        speak = f"I couldn't find direct trains from {origin} to {destination} on that date."
    return ToolResult(
        data={"origin": origin, "destination": destination, "date": when.date().isoformat(),
              "trains": trains, "live": "live_trains_unavailable" not in res.warnings, "book": links,
              "unavailable_reason": indian_rail.LAST_ERROR if not trains else None},
        speak=speak, ui_event="SHOW_TRAINS", attribution=["Train data: IRCTC API via RapidAPI; fares are estimates"],
    )


from services import indian_rail  # noqa: E402  (LAST_ERROR: why live trains failed)

GROUP_TYPES = ["solo", "couple", "friends", "family"]
PACES = ["relaxed", "moderate", "packed"]


def _trip_dates(start_date: Optional[str], days: int) -> list[str]:
    try:
        start = datetime.strptime(start_date, "%Y-%m-%d") if start_date else None
    except ValueError:
        start = None
    start = start or (datetime.now() + timedelta(days=7))
    return [(start + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(days)]


def _style_for(budget_inr: int, travellers: int, days: int) -> str:
    per_day = budget_inr / max(1, travellers) / max(1, days)
    return "backpacker" if per_day < 2500 else "luxury" if per_day > 9000 else "standard"


@registry.tool(
    "plan_itinerary",
    "Full day-by-day trip plan shown on screen (with a Download PDF button): timings for each day, where to stay, "
    "food, hidden gems, how to reach, budget split, for solo / couple / friends / family. Use for any itinerary request, "
    "e.g. 'Varanasi ki 5 din ki itinerary, 20 hazar budget'.",
    tags=["chat", "voice"],
    destination=Param("string", "Where the trip is", required=True),
    days=Param("integer", "Trip length in days", default=3),
    budget_inr=Param("integer", "Total budget in rupees for everyone", default=20000),
    origin=Param("string", "Starting city", default="Delhi"),
    travellers=Param("integer", "Number of people", default=1),
    group_type=Param("string", "Who is travelling", enum=GROUP_TYPES, default="solo"),
    start_date=Param("string", "First day as YYYY-MM-DD, exactly the date they said; omit if not said"),
    pace=Param("string", "How full the days should be", enum=PACES, default="moderate"),
    interests=Param("string", "Comma-separated interests, e.g. food, heritage, spiritual, nature, adventure"),
    language=Param("string", "Reply language", enum=["en", "hi", "hinglish"], default="hinglish"),
)
async def plan_itinerary(destination: str, days: int = 3, budget_inr: int = 20000, origin: str = "Delhi",
                         travellers: int = 1, group_type: str = "solo", start_date: Optional[str] = None,
                         pace: str = "moderate", interests: Optional[str] = None,
                         language: str = "hinglish") -> ToolResult:
    from services.itinerary_service import generate_itinerary
    from services.tools.guide_tools import split_budget_plan

    days = max(1, min(int(days or 3), 15))
    travellers = max(1, int(travellers or 1))
    if group_type == "solo":
        travellers = 1
    dates = _trip_dates(start_date, days)
    wants = [i.strip() for i in (interests or "").split(",") if i.strip()]
    wants += [f"{pace} pace", f"travelling as {group_type} ({travellers} people)"]
    itinerary = await generate_itinerary(
        destination=destination, days=days, budget_inr=budget_inr, origin=origin, travellers=travellers,
        month=int(dates[0][5:7]), interests=wants, language=language,
    )
    for i, day in enumerate(itinerary.get("days") or []):
        if i < len(dates):
            day["date"] = dates[i]
    style = _style_for(budget_inr, travellers, days)
    itinerary.update({
        "trip": {
            "destination": destination, "origin": origin, "days": days, "start_date": dates[0], "end_date": dates[-1],
            "travellers": travellers, "group_type": group_type, "pace": pace, "budget_inr": budget_inr,
            "per_person_inr": round(budget_inr / travellers), "style": style,
            "interests": [i.strip() for i in (interests or "").split(",") if i.strip()],
        },
        "budget": split_budget_plan(budget_inr, travellers, days, style),
    })
    who = {"solo": "solo", "couple": "for two", "friends": f"for {travellers} friends", "family": "for the family"}[group_type]
    speak = (f"Ho gaya! Your {days}-day {destination} plan {who}, {dates[0]} to {dates[-1]}, is ready. "
             f"Tap 'Review itinerary' on screen to see every day with the budget, or 'Download PDF' to keep it.")
    if itinerary.get("is_template"):
        speak = (f"I couldn't reach the planner just now, so this {days}-day {destination} plan is a basic template — "
                 f"treat timings as a starting point.")
    return ToolResult(data=itinerary, speak=speak, ui_event="SHOW_ITINERARY")


# ── booking drafts ───────────────────────────────────────────────────────────
def booking_links(kind: str, origin: str, destination: str, day: Optional[str], travellers: int = 1,
                  nights: int = 1) -> list[dict]:
    """Pre-filled search links on real booking sites. We never take payment ourselves."""
    if kind == "flight":
        q = f"Flights from {origin} to {destination}" + (f" on {day}" if day else "")
        return [
            {"site": "Google Flights", "url": f"https://www.google.com/travel/flights?q={quote(q)}"},
            {"site": "Skyscanner", "url": f"https://www.skyscanner.co.in/transport/flights-from/{quote(origin[:3].lower())}/"},
        ]
    if kind == "train":
        return [
            {"site": "IRCTC", "url": "https://www.irctc.co.in/nget/train-search"},
            {"site": "ConfirmTkt", "url": f"https://www.confirmtkt.com/rbooking-d/trains/from/{quote(origin)}/to/{quote(destination)}"},
        ]
    if kind == "bus":
        return [{"site": "redBus", "url": f"https://www.redbus.in/bus-tickets/{quote(origin.lower())}-to-{quote(destination.lower())}"}]
    if kind == "stay":
        checkin = day or (date.today() + timedelta(days=7)).isoformat()
        checkout = (date.fromisoformat(checkin) + timedelta(days=max(1, nights))).isoformat()
        params = urlencode({"ss": destination, "checkin": checkin, "checkout": checkout,
                            "group_adults": max(1, travellers), "no_rooms": max(1, (travellers + 1) // 2)})
        return [{"site": "Booking.com", "url": f"https://www.booking.com/searchresults.html?{params}"}]
    return []


@registry.tool(
    "prepare_booking",
    "Prepare a booking for a flight, train, bus or stay the user chose: a summary to confirm plus links "
    "that open the official booking site pre-filled. Payment happens on that site.",
    tags=["chat", "voice"],
    kind=Param("string", "What to book", required=True, enum=["flight", "train", "bus", "stay"]),
    destination=Param("string", "Destination city (or stay location)", required=True),
    origin=Param("string", "Origin city (not needed for stays)"),
    date=DATE,
    travellers=Param("integer", "Number of people", default=1),
    nights=Param("integer", "Nights, for stays", default=1),
    item=Param("string", "Chosen option, e.g. flight 6E 2131, train 12015, or a hotel name"),
)
async def prepare_booking(kind: str, destination: str, origin: Optional[str] = None, date: Optional[str] = None,
                          travellers: int = 1, nights: int = 1, item: Optional[str] = None) -> ToolResult:
    day = _parse_date(date).date().isoformat()
    links = booking_links(kind, origin or "", destination, day, travellers, nights)
    draft = {"kind": kind, "item": item, "origin": origin, "destination": destination, "date": day,
             "travellers": travellers, "nights": nights if kind == "stay" else None, "status": "draft",
             "links": links}
    what = item or kind
    speak = (f"I've prepared the {what} booking for {travellers} on {day}. Tap the link to confirm and pay "
             f"on {links[0]['site']}." if links else "I've noted the booking details.")
    return ToolResult(data=draft, speak=speak, ui_event="SHOW_BOOKING")
