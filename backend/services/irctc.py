"""
IRCTC API (RapidAPI listing "IRCTC" by IRCTCAPI, host irctc1.p.rapidapi.com) — every endpoint the app uses.

  search_station      GET /api/v1/searchStation?query=
  search_train        GET /api/v1/searchTrain?query=
  live_status         GET /api/v1/liveTrainStatus?trainNo=&startDay=
  schedule            GET /api/v1/getTrainScheduleV2 | getTrainSchedule ?trainNo=
  pnr_status          GET /api/v3/getPNRStatus?pnrNumber=
  seat_availability   GET /api/v2 | v1 /checkSeatAvailability?classType&fromStationCode&toStationCode&quota&trainNo&date
  train_classes       GET /api/v1/getTrainClasses?trainNo=
  fare                GET /api/v2 | v1 /getFare?trainNo&fromStationCode&toStationCode
  trains_by_station   GET /api/v3/getTrainsByStation?stationCode=
  live_station        GET /api/v3/getLiveStation?fromStationCode&toStationCode&hours=

Where the listing has a V2/V3 and an older version, the newer is tried first and the older on 404.
The Basic plan has a request quota, so answers are cached (long for static data, minutes for live data).
Response shapes differ between endpoints and versions, so fields are read with `pick`, which accepts
snake_case, camelCase and PascalCase spellings.
"""
from __future__ import annotations

import logging
import os
import re
from typing import Any, Dict, Iterable, List, Optional, Tuple

import httpx

from services.providers.base import cache

logger = logging.getLogger(__name__)

HOST = "irctc1.p.rapidapi.com"
BASE = f"https://{HOST}"
ATTRIBUTION = "Train data: IRCTC API via RapidAPI"

DAY = 24 * 3600
TTL = {"station": 30 * DAY, "train": 30 * DAY, "schedule": 7 * DAY, "classes": 30 * DAY, "fare": DAY,
       "seats": 10 * 60, "live": 2 * 60, "pnr": 5 * 60, "board": DAY, "live_station": 2 * 60}


class RailError(Exception):
    """The provider could not answer; the message is safe to show the user."""


def _norm_key(k: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(k).lower())


def pick(d: Any, *names: str, default=None):
    """First present value among several spellings: pick(row, 'train_name', 'trainName', 'TrainName')."""
    if not isinstance(d, dict):
        return default
    keys = {_norm_key(k): v for k, v in d.items()}
    for n in names:
        v = keys.get(_norm_key(n))
        if v not in (None, "", [], {}):
            return v
    return default


def as_list(v: Any) -> List[dict]:
    if isinstance(v, list):
        return [x for x in v if isinstance(x, dict)]
    if isinstance(v, dict):
        for k in ("data", "trains", "route", "list", "result"):
            if isinstance(v.get(k), list):
                return [x for x in v[k] if isinstance(x, dict)]
    return []


async def _get(kind: str, attempts: Iterable[Tuple[str, Dict[str, Any]]], cache_key: str) -> Any:
    """GET the first endpoint that exists (404 → next); return body['data']. Cached per kind."""
    key = os.environ.get("RAPIDAPI_KEY", "")
    if not key:
        raise RailError("RAPIDAPI_KEY is not set")
    hit = cache.get(f"irctc:{cache_key}")
    if hit is not None:
        return hit
    last = "no endpoint answered"
    async with httpx.AsyncClient(timeout=15.0) as client:
        for path, params in attempts:
            try:
                res = await client.get(BASE + path, params={k: v for k, v in params.items() if v not in (None, "")},
                                       headers={"X-RapidAPI-Key": key, "X-RapidAPI-Host": HOST})
            except httpx.HTTPError as exc:
                last = f"{exc.__class__.__name__}"
                continue
            if res.status_code == 404:
                last = f"{path} not found"
                continue
            if res.status_code == 429:
                raise RailError("the IRCTC API quota for this period is used up (429)")
            if res.status_code in (401, 403):
                raise RailError(f"the RapidAPI key is not subscribed to the IRCTC API ({res.status_code})")
            if res.status_code != 200:
                raise RailError(f"IRCTC API error {res.status_code}")
            try:
                body = res.json()
            except ValueError:
                raise RailError("IRCTC API sent an unreadable answer")
            if body.get("status") is False:
                raise RailError(str(body.get("message") or "IRCTC API had no answer")[:200])
            data = body.get("data")
            if data in (None, "", [], {}):
                raise RailError(str(body.get("message") or "no data for that")[:200])
            cache.set(f"irctc:{cache_key}", data, TTL[kind])
            logger.info("irctc %s via %s", kind, path)
            return data
    raise RailError(last)


# ── lookups ──────────────────────────────────────────────────────────────────
async def search_station(query: str) -> List[dict]:
    q = (query or "").strip()
    data = await _get("station", [("/api/v1/searchStation", {"query": q})], f"st:{q.lower()}")
    out = []
    for s in as_list(data):
        code = pick(s, "code", "station_code", "stationCode")
        if code:
            out.append({"code": str(code).upper(), "name": pick(s, "eng_name", "name", "station_name", default=code),
                        "state": pick(s, "state_name", "state")})
    return out


async def station_code(text: str) -> Tuple[str, str]:
    """'NDLS' → ('NDLS', …); 'Varanasi' → the main station. Local table first (no quota), then the API."""
    t = (text or "").strip()
    if re.fullmatch(r"[A-Za-z]{2,5}", t) and t.upper() == t:
        return t.upper(), t.upper()
    try:
        from services.stations import find_by_city
        st = find_by_city(t)
        if st and st.code:
            return st.code.upper(), st.name or t
    except Exception:  # table missing: ask the API
        pass
    rows = await search_station(t)
    if not rows:
        raise RailError(f"no railway station found for '{t}'")
    return rows[0]["code"], rows[0]["name"]


async def search_train(query: str) -> List[dict]:
    q = (query or "").strip()
    data = await _get("train", [("/api/v1/searchTrain", {"query": q})], f"tr:{q.lower()}")
    return [{"train_number": str(pick(t, "train_number", "trainNumber", "number", default="")),
             "train_name": pick(t, "eng_train_name", "train_name", "trainName", "name")}
            for t in as_list(data) if pick(t, "train_number", "trainNumber", "number")]


def train_no(text: str) -> str:
    digits = "".join(c for c in str(text or "") if c.isdigit())
    if len(digits) != 5:
        raise RailError("a train number has 5 digits")
    return digits


# ── live ─────────────────────────────────────────────────────────────────────
def _stop(s: dict) -> dict:
    return {
        "name": pick(s, "station_name", "stationName", "name"),
        "code": pick(s, "station_code", "stationCode", "code"),
        "arrives": pick(s, "eta", "sta", "arrival_time", "arrivalTime", "arrive"),
        "departs": pick(s, "etd", "std", "departure_time", "departureTime", "depart"),
        "delay_min": pick(s, "arrival_delay", "delay", "delayArrival"),
        "platform": pick(s, "platform_number", "platform", "pf"),
        "km": pick(s, "distance_from_source", "distance", "km"),
        "day": pick(s, "day", "day_count"),
    }


async def live_status(train: str, start_day: int = 0) -> dict:
    n = train_no(train)
    sd = max(0, min(int(start_day or 0), 4))
    d = await _get("live", [("/api/v1/liveTrainStatus", {"trainNo": n, "startDay": sd})], f"live:{n}:{sd}")
    where = pick(d, "current_station_name", "currentStationName")
    info = pick(d, "current_location_info")
    if not where and isinstance(info, list) and info and isinstance(info[0], dict):
        where = info[0].get("readable_message")
    delay = pick(d, "delay", "delay_in_min")
    upcoming = [_stop(s) for s in as_list(pick(d, "upcoming_stations", "upcomingStations", default=[]))][:6]
    return {
        "train_number": n, "train_name": pick(d, "train_name", "trainName"),
        "at": where, "status": pick(d, "new_message", "title", "status_message", "status"),
        "delay_min": int(delay) if str(delay or "").lstrip("-").isdigit() else None,
        "updated": pick(d, "status_as_of", "update_time", "updated"),
        "source": pick(d, "source_stn_name", "source"), "destination": pick(d, "dest_stn_name", "destination"),
        "eta_destination": pick(d, "eta_destination", "destination_eta"),
        "next": [u for u in upcoming if u["name"]],
    }


async def schedule(train: str) -> dict:
    n = train_no(train)
    d = await _get("schedule", [("/api/v1/getTrainScheduleV2", {"trainNo": n}),
                                ("/api/v1/getTrainSchedule", {"trainNo": n})], f"sched:{n}")
    route = as_list(pick(d, "route", "stations", "schedule", default=d))
    stops = [_stop(s) for s in route]
    stops = [s for s in stops if s["name"] or s["code"]]
    return {"train_number": n, "train_name": pick(d, "train_name", "trainName") if isinstance(d, dict) else None,
            "runs_on": pick(d, "run_days", "runDays", "running_days") if isinstance(d, dict) else None,
            "stops": stops}


async def pnr_status(pnr: str) -> dict:
    p = "".join(c for c in str(pnr or "") if c.isdigit())
    if len(p) != 10:
        raise RailError("a PNR has 10 digits")
    d = await _get("pnr", [("/api/v3/getPNRStatus", {"pnrNumber": p})], f"pnr:{p}")
    passengers = []
    for i, x in enumerate(as_list(pick(d, "PassengerStatus", "passenger_status", "passengers", default=[]))):
        passengers.append({
            "n": pick(x, "Number", "number", "passenger_serial_number", default=i + 1),
            "booking": pick(x, "BookingStatus", "booking_status", "BookingStatusNew"),
            "now": pick(x, "CurrentStatus", "current_status", "CurrentStatusNew"),
            "coach": pick(x, "Coach", "coach", "CurrentCoachId"),
            "berth": pick(x, "Berth", "berth", "CurrentBerthNo"),
            "chance": pick(x, "Prediction", "ConfirmTktStatus", "prediction"),
        })
    return {
        "pnr": p,
        "train_number": pick(d, "TrainNo", "train_number"), "train_name": pick(d, "TrainName", "train_name"),
        "date": pick(d, "Doj", "date_of_journey", "SourceDoj"),
        "from": pick(d, "BoardingStationName", "BoardingPoint", "From", "from"),
        "to": pick(d, "ReservationUptoName", "ReservationUpto", "To", "to"),
        "class": pick(d, "Class", "class", "journey_class"),
        "departs": pick(d, "DepartureTime", "departure_time"), "arrives": pick(d, "ArrivalTime", "arrival_time"),
        "chart_prepared": bool(pick(d, "ChartPrepared", "chart_prepared", default=False)),
        "cancelled": bool(pick(d, "TrainCancelledFlag", "train_cancelled", default=False)),
        "fare": pick(d, "TicketFare", "BookingFare", "fare"),
        "passengers": passengers,
    }


# ── seats and fares ──────────────────────────────────────────────────────────
async def seat_availability(train: str, frm: str, to: str, date: str, cls: str, quota: str = "GN") -> List[dict]:
    n = train_no(train)
    params = {"classType": cls, "fromStationCode": frm, "toStationCode": to, "quota": quota, "trainNo": n, "date": date}
    d = await _get("seats", [("/api/v2/checkSeatAvailability", params), ("/api/v1/checkSeatAvailability", params)],
                   f"seats:{n}:{frm}:{to}:{date}:{cls}:{quota}")
    rows = as_list(d) or ([d] if isinstance(d, dict) else [])
    return [{"date": pick(r, "date", "availability_date", "journey_date"),
             "status": pick(r, "current_status", "availability_status", "status", "seat_status"),
             "chance": pick(r, "confirm_probability", "confirm_probability_percent", "prediction"),
             "fare": pick(r, "total_fare", "fare", "ticket_fare")} for r in rows]


async def train_classes(train: str) -> List[str]:
    n = train_no(train)
    d = await _get("classes", [("/api/v1/getTrainClasses", {"trainNo": n})], f"classes:{n}")
    out = []
    for c in d if isinstance(d, list) else as_list(d):
        code = c if isinstance(c, str) else pick(c, "value", "class_code", "code", "classType")
        if code:
            out.append(str(code))
    return out


async def fare(train: str, frm: str, to: str) -> List[dict]:
    n = train_no(train)
    params = {"trainNo": n, "fromStationCode": frm, "toStationCode": to}
    d = await _get("fare", [("/api/v2/getFare", params), ("/api/v1/getFare", params)], f"fare:{n}:{frm}:{to}")
    out = []
    groups = {"general": pick(d, "general", "General"), "tatkal": pick(d, "tatkal", "Tatkal")} if isinstance(d, dict) else {"general": d}
    for quota, rows in groups.items():
        for r in as_list(rows) if not isinstance(rows, list) else rows:
            if isinstance(r, dict) and pick(r, "classType", "class_type", "class"):
                out.append({"class": pick(r, "classType", "class_type", "class"), "quota": quota,
                            "fare_inr": pick(r, "fare", "total_fare", "totalFare")})
    return out


# ── station boards ───────────────────────────────────────────────────────────
async def trains_by_station(code: str) -> dict:
    c = code.upper()
    d = await _get("board", [("/api/v3/getTrainsByStation", {"stationCode": c})], f"board:{c}")

    def rows(name):
        return [{"train_number": str(pick(t, "trainNo", "train_no", "train_number", default="")),
                 "train_name": pick(t, "trainName", "train_name"),
                 "arrives": pick(t, "arrivalTime", "arrival_time"), "departs": pick(t, "departureTime", "departure_time"),
                 "from": pick(t, "source", "from_station_name"), "to": pick(t, "destination", "to_station_name")}
                for t in as_list(pick(d, name, default=[]))]

    if isinstance(d, list):  # some versions send one flat list
        d = {"passing": d}
    return {"station": c, "passing": rows("passing"), "originating": rows("originating"), "destinating": rows("destinating")}


async def live_station(code: str, hours: int = 2, to: Optional[str] = None) -> List[dict]:
    c = code.upper()
    h = max(1, min(int(hours or 2), 8))
    d = await _get("live_station", [("/api/v3/getLiveStation", {"fromStationCode": c, "toStationCode": to, "hours": h})],
                   f"livest:{c}:{to}:{h}")
    out = []
    for t in as_list(d):
        out.append({"train_number": str(pick(t, "trainNumber", "train_number", "trainNo", default="")),
                    "train_name": pick(t, "trainName", "train_name"),
                    "from": pick(t, "sourceStationName", "source"), "to": pick(t, "destinationStationName", "destination"),
                    "arrives": pick(t, "expectedArrivalTime", "arrival_time", "eta"),
                    "departs": pick(t, "expectedDepartureTime", "departure_time", "etd"),
                    "platform": pick(t, "platform", "platform_number"), "delay": pick(t, "delay", "delayArrival")})
    return out
