"""
Indian Railways tools on the IRCTC API (services/irctc.py), for chat and live voice:

  train_live_status   where a train is right now, delay, next stations
  pnr_status          booking / current status, coach and berth, chart prepared
  train_schedule      every stop with times, day and platform
  seat_availability   seats for a class and quota over the next days, with fare
  train_fare          fare per class (general and tatkal) and the classes a train has
  station_trains      trains at a station: live arrivals in the next hours, or all trains that stop there
  find_train          train number from a name ("Rajdhani Mumbai"), or the reverse
  find_station        station code from a name ("Varanasi" → BSB)

The Basic RapidAPI plan has a quota, so each tool makes as few calls as it can and results are cached.
"""
from __future__ import annotations

import datetime as dt
import re
from typing import Optional

from services import irctc
from services.providers.base import ToolResult
from services.tools.registry import Param, registry

TRAIN = Param("string", "Train number (5 digits) or name, e.g. 12951 or 'Mumbai Rajdhani'", required=True)
CLASSES = ["1A", "2A", "3A", "3E", "SL", "CC", "EC", "2S", "EA"]
QUOTAS = ["GN", "TQ", "PT", "LD", "SS"]
QUOTA_NAMES = {"GN": "general", "TQ": "tatkal", "PT": "premium tatkal", "LD": "ladies", "SS": "senior citizen"}


def _fail(exc: Exception, what: str) -> ToolResult:
    return ToolResult(data={"error": "provider_unavailable", "detail": str(exc)},
                      speak=f"I couldn't get the {what} just now: {exc}.")


async def _train(text: str) -> tuple[str, Optional[str]]:
    """A train number from a number or a name (one searchTrain call for names)."""
    digits = re.sub(r"\D", "", text or "")
    if len(digits) == 5:
        return digits, None
    rows = await irctc.search_train(text)
    if not rows:
        raise irctc.RailError(f"no train found for '{text}'")
    return rows[0]["train_number"], rows[0]["train_name"]


def _date(text: Optional[str]) -> str:
    try:
        return dt.date.fromisoformat((text or "")[:10]).isoformat()
    except ValueError:
        return (dt.date.today() + dt.timedelta(days=1)).isoformat()


@registry.tool(
    "train_live_status",
    "Live running status of a train: where it is now, how late, and the next stations with expected times. "
    "Use for 'meri train kahan hai', '12951 late hai kya', 'Rajdhani abhi kidhar pahunchi'.",
    tags=["chat", "voice"],
    train=TRAIN,
    started=Param("integer", "When the train left its first station: 0 today, 1 yesterday, 2 two days ago", default=0),
)
async def train_live_status(train: str, started: int = 0) -> ToolResult:
    try:
        number, _ = await _train(train)
        s = await irctc.live_status(number, started)
    except irctc.RailError as exc:
        return _fail(exc, "live status")
    late = s.get("delay_min")
    speak = (f"{s.get('train_name') or number} is " + (f"running {late} minutes late" if late else "running on time")
             + (f", now near {s['at']}" if s.get("at") else "") + ".")
    if s["next"]:
        speak += f" Next stop: {s['next'][0]['name']}" + (f" at {s['next'][0]['arrives']}" if s["next"][0].get("arrives") else "") + "."
    return ToolResult(data=s, speak=speak, ui_event="SHOW_TRAIN_STATUS", attribution=[irctc.ATTRIBUTION])


@registry.tool(
    "pnr_status",
    "PNR status of a booked train ticket: confirmed / RAC / waitlist for each passenger, coach and berth, and "
    "whether the chart is prepared. Never read the PNR number back aloud.",
    tags=["chat", "voice"],
    pnr=Param("string", "10-digit PNR number", required=True),
)
async def pnr_status(pnr: str) -> ToolResult:
    try:
        p = await irctc.pnr_status(pnr)
    except irctc.RailError as exc:
        return _fail(exc, "PNR status")
    people = p["passengers"]
    if people:
        parts = []
        for x in people[:4]:
            seat = " ".join(str(v) for v in (x.get("coach"), x.get("berth")) if v)
            parts.append(f"passenger {x['n']}: {x.get('now') or x.get('booking')}" + (f", {seat}" if seat and seat not in str(x.get("now")) else ""))
        speak = f"{p.get('train_name') or 'Your train'} on {p.get('date') or 'that date'} — " + "; ".join(parts) + "."
    else:
        speak = f"I found the PNR for {p.get('train_name') or 'your train'}, but no passenger status yet."
    speak += " The chart is prepared." if p["chart_prepared"] else " The chart isn't prepared yet."
    if p["cancelled"]:
        speak = "Heads up: this train is marked cancelled. " + speak
    return ToolResult(data=p, speak=speak, ui_event="SHOW_PNR", attribution=[irctc.ATTRIBUTION])


@registry.tool(
    "train_schedule",
    "Full timetable of a train: every stop with arrival, departure, day and distance, and the days it runs.",
    tags=["chat", "voice"],
    train=TRAIN,
)
async def train_schedule(train: str) -> ToolResult:
    try:
        number, name = await _train(train)
        s = await irctc.schedule(number)
    except irctc.RailError as exc:
        return _fail(exc, "schedule")
    s["train_name"] = s.get("train_name") or name
    stops = s["stops"]
    speak = (f"{s['train_name'] or number} has {len(stops)} stops, from {stops[0]['name']} to {stops[-1]['name']}."
             if stops else f"I couldn't read the stops of train {number}.")
    return ToolResult(data=s, speak=speak, ui_event="SHOW_SCHEDULE", attribution=[irctc.ATTRIBUTION])


@registry.tool(
    "seat_availability",
    "Seat availability on a train for a class and quota for the next few days (available / RAC / waitlist, "
    "chance of confirmation) with the fare. Ask the class if unknown; sleeper (SL) is a fine default for budget.",
    tags=["chat", "voice"],
    train=TRAIN,
    origin=Param("string", "Boarding station or city, e.g. NDLS or Delhi", required=True),
    destination=Param("string", "Destination station or city", required=True),
    date=Param("string", "Journey date YYYY-MM-DD", required=True),
    travel_class=Param("string", "Class", enum=CLASSES, default="SL"),
    quota=Param("string", "Quota: GN general, TQ tatkal, PT premium tatkal, LD ladies, SS senior", enum=QUOTAS, default="GN"),
)
async def seat_availability(train: str, origin: str, destination: str, date: str,
                            travel_class: str = "SL", quota: str = "GN") -> ToolResult:
    try:
        number, name = await _train(train)
        (a, a_name), (b, b_name) = await irctc.station_code(origin), await irctc.station_code(destination)
        rows = await irctc.seat_availability(number, a, b, _date(date), travel_class, quota)
    except irctc.RailError as exc:
        return _fail(exc, "seat availability")
    first = rows[0] if rows else {}
    speak = (f"{travel_class} {QUOTA_NAMES[quota]} on {first.get('date') or _date(date)}: {first.get('status') or 'no status'}"
             + (f", fare about ₹{first['fare']}" if first.get("fare") else "") + "."
             if rows else "IRCTC returned no availability for that.")
    return ToolResult(data={"train_number": number, "train_name": name, "from": a, "from_name": a_name, "to": b,
                            "to_name": b_name, "class": travel_class, "quota": quota, "days": rows,
                            "book": "https://www.irctc.co.in/nget/train-search"},
                      speak=speak, ui_event="SHOW_SEATS", attribution=[irctc.ATTRIBUTION])


@registry.tool(
    "train_fare",
    "Official fare of a train between two stations for each class (general and tatkal), and which classes it has.",
    tags=["chat", "voice"],
    train=TRAIN,
    origin=Param("string", "From station or city", required=True),
    destination=Param("string", "To station or city", required=True),
)
async def train_fare(train: str, origin: str, destination: str) -> ToolResult:
    try:
        number, name = await _train(train)
        (a, a_name), (b, b_name) = await irctc.station_code(origin), await irctc.station_code(destination)
        fares = await irctc.fare(number, a, b)
    except irctc.RailError as exc:
        return _fail(exc, "fare")
    general = [f for f in fares if f["quota"] == "general" and f.get("fare_inr")]
    speak = ("Fares: " + ", ".join(f"{f['class']} ₹{f['fare_inr']}" for f in general[:4]) + "."
             if general else "IRCTC didn't return fares for that journey.")
    return ToolResult(data={"train_number": number, "train_name": name, "from": a, "from_name": a_name, "to": b,
                            "to_name": b_name, "fares": fares},
                      speak=speak, ui_event="SHOW_FARE", attribution=[irctc.ATTRIBUTION])


@registry.tool(
    "station_trains",
    "Trains at a railway station. With `hours`: live arrivals/departures expected in the next hours, with "
    "platform and delay ('Howrah pe agle 2 ghante mein kaunsi trains hain'). Without: all trains that stop there.",
    tags=["chat", "voice"],
    station=Param("string", "Station name or code, e.g. 'Howrah' or HWH", required=True),
    hours=Param("integer", "Look ahead this many hours (1-8) for live arrivals"),
    to=Param("string", "Only trains going towards this station"),
)
async def station_trains(station: str, hours: Optional[int] = None, to: Optional[str] = None) -> ToolResult:
    try:
        code, name = await irctc.station_code(station)
        to_code = (await irctc.station_code(to))[0] if to else None
        if hours or to_code:
            trains = await irctc.live_station(code, hours or 2, to_code)
            board = {"station": code, "station_name": name, "live": True, "hours": hours or 2, "trains": trains}
        else:
            b = await irctc.trains_by_station(code)
            trains = b["passing"] + b["originating"] + b["destinating"]
            board = {"station": code, "station_name": name, "live": False, **b, "trains": trains}
    except irctc.RailError as exc:
        return _fail(exc, "station trains")
    first = trains[0] if trains else {}
    speak = (f"{len(trains)} trains at {name}" + (f" in the next {board['hours']} hours" if board["live"] else "")
             + (f"; the first is {first.get('train_name')}" if first.get("train_name") else "") + "."
             if trains else f"No trains listed at {name} for that.")
    return ToolResult(data=board, speak=speak, ui_event="SHOW_STATION_BOARD", attribution=[irctc.ATTRIBUTION])


@registry.tool(
    "find_train",
    "Find a train's number from its name or part of it ('Vande Bharat Varanasi', 'Rajdhani Mumbai'), or the name "
    "from a number.",
    tags=["chat", "voice"],
    query=Param("string", "Train name or number", required=True),
)
async def find_train(query: str) -> ToolResult:
    try:
        rows = await irctc.search_train(query)
    except irctc.RailError as exc:
        return _fail(exc, "train search")
    speak = (", ".join(f"{r['train_name']} is {r['train_number']}" for r in rows[:3]) + "."
             if rows else f"No train matches '{query}'.")
    return ToolResult(data={"query": query, "kind": "train", "results": rows[:12]}, speak=speak,
                      ui_event="SHOW_RAIL_LOOKUP", attribution=[irctc.ATTRIBUTION])


@registry.tool(
    "find_station",
    "Find railway station codes for a city or station name (e.g. Varanasi → BSB, Banaras → BSBS).",
    tags=["chat", "voice"],
    query=Param("string", "City or station name", required=True),
)
async def find_station(query: str) -> ToolResult:
    try:
        rows = await irctc.search_station(query)
    except irctc.RailError as exc:
        return _fail(exc, "station search")
    speak = (", ".join(f"{r['name']} is {r['code']}" for r in rows[:3]) + "." if rows else f"No station matches '{query}'.")
    return ToolResult(data={"query": query, "kind": "station", "results": rows[:12]}, speak=speak,
                      ui_event="SHOW_RAIL_LOOKUP", attribution=[irctc.ATTRIBUTION])
