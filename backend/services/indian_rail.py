"""
Live trains between two stations, through RapidAPI.

Two RapidAPI listings are tried with the same RAPIDAPI_KEY, so the app works with
whichever one the key is subscribed to:
  1. irctc1        (IRCTC API by IRCTCAPI — has a free Basic plan)  GET /api/v3/trainBetweenStations
  2. indian-railway1                                                GET /trains/betweenStations
RAPIDAPI_RAIL_PROVIDERS can reorder or limit them, e.g. "irctc1" or "indian-railway1,irctc1".

If neither answers, the sample rows below are returned marked `_sample`, and the
travel layer reports "live trains unavailable" with the provider's reason
(LAST_ERROR) instead of showing made-up train numbers.
"""
import logging
import os
import time
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import httpx

logger = logging.getLogger(__name__)


class IndianRailAuthError(Exception):
    pass


_TRAIN_CACHE: Dict[str, Tuple[float, List[Dict[str, Any]]]] = {}
LAST_ERROR: Optional[str] = None  # why live data failed last time, shown to the user


def _minutes(text: Any) -> Optional[int]:
    """'19:25' or '19h 25m' → 1165."""
    if isinstance(text, (int, float)):
        return int(text)
    digits = [int(x) for x in "".join(c if c.isdigit() else " " for c in str(text or "")).split()]
    if len(digits) >= 2:
        return digits[0] * 60 + digits[1]
    return digits[0] * 60 if digits else None


# Rough Indian Railways fare per km by class (2025 base fares + reservation), for estimates only.
FARE_PER_KM = {"2S": 0.32, "SL": 0.55, "CC": 1.25, "3E": 1.25, "3A": 1.40, "2A": 2.00, "EC": 2.50, "1A": 3.30, "EA": 3.60}
AVG_KMPH = 55


def estimate_fare(class_code: str, minutes: Optional[int]) -> Optional[int]:
    """Typical fare from travel time (≈ distance). Marked as an estimate wherever it is shown."""
    per_km = FARE_PER_KM.get(class_code)
    if not per_km or not minutes:
        return None
    km = minutes / 60 * AVG_KMPH
    return int(round((km * per_km + (20 if class_code in ("2S", "SL") else 60)) / 10) * 10)


def _irctc1(data: dict, frm: str, to: str) -> List[Dict[str, Any]]:
    rows = []
    for t in data.get("data") or []:
        minutes = _minutes(t.get("duration"))
        classes = [{"class_code": c, "price_inr": estimate_fare(c, minutes), "availability": "fare estimate · check IRCTC"}
                   for c in (t.get("class_type") or [])]
        classes = [c for c in classes if c["price_inr"]]
        rows.append({
            "train_number": str(t.get("train_number") or ""),
            "train_name": t.get("train_name") or "Train",
            "from_station_code": t.get("from") or frm,
            "to_station_code": t.get("to") or to,
            "dep_time": t.get("from_std") or t.get("from_sta"),
            "arr_time": t.get("to_sta") or t.get("to_std"),
            "duration_minutes": minutes,
            "run_days": t.get("run_days"),
            "classes": classes,
        })
    return rows


def _indian_railway1(data: dict, frm: str, to: str) -> List[Dict[str, Any]]:
    rows = []
    for t in data.get("data") or []:
        rows.append({
            "train_number": str(t.get("train_number") or ""),
            "train_name": t.get("train_name") or "Train",
            "from_station_code": frm,
            "to_station_code": to,
            "dep_time": t.get("departure_time"),
            "arr_time": t.get("arrival_time"),
            "duration_minutes": _minutes(t.get("duration_minutes") or t.get("duration")),
            "classes": t.get("classes") or [],
        })
    return rows


PROVIDERS = {
    "irctc1": {
        "host": "irctc1.p.rapidapi.com",
        "url": lambda f, t, d: f"https://irctc1.p.rapidapi.com/api/v3/trainBetweenStations"
                               f"?fromStationCode={f}&toStationCode={t}&dateOfJourney={d.strftime('%Y-%m-%d')}",
        "parse": _irctc1,
    },
    "indian-railway1": {
        "host": os.environ.get("RAPIDAPI_INDIAN_RAIL_HOST", "indian-railway1.p.rapidapi.com"),
        "url": lambda f, t, d: f"{os.environ.get('RAPIDAPI_INDIAN_RAIL_BASE_URL', 'https://indian-railway1.p.rapidapi.com')}"
                               f"/trains/betweenStations?from={f}&to={t}&date={d.strftime('%Y%m%d')}",
        "parse": _indian_railway1,
    },
}


def _reason(res: httpx.Response) -> str:
    try:
        msg = res.json().get("message") or res.text
    except ValueError:
        msg = res.text
    return f"{res.status_code}: {str(msg)[:160]}"


async def _live(frm: str, to: str, date: datetime, key: str) -> List[Dict[str, Any]]:
    global LAST_ERROR
    order = [p.strip() for p in os.environ.get("RAPIDAPI_RAIL_PROVIDERS", "irctc1,indian-railway1").split(",")]
    errors = []
    async with httpx.AsyncClient(timeout=12.0) as client:
        for name in order:
            p = PROVIDERS.get(name)
            if not p:
                continue
            try:
                res = await client.get(p["url"](frm, to, date), headers={"X-RapidAPI-Key": key, "X-RapidAPI-Host": p["host"]})
            except httpx.HTTPError as exc:
                errors.append(f"{name}: {exc.__class__.__name__}")
                continue
            if res.status_code != 200:
                errors.append(f"{name} {_reason(res)}")
                continue
            try:
                body = res.json()
            except ValueError:
                errors.append(f"{name}: not JSON")
                continue
            if body.get("status") is False:
                errors.append(f"{name}: {str(body.get('message'))[:160]}")
                continue
            rows = p["parse"](body, frm, to)
            LAST_ERROR = None
            logger.info("trains %s→%s from %s: %d", frm, to, name, len(rows))
            return rows
    LAST_ERROR = "; ".join(errors) or "no provider configured"
    logger.warning("live trains unavailable: %s", LAST_ERROR)
    return []


async def live_status(train_number: str, start_day: int = 0) -> Dict[str, Any]:
    """Where a running train is now and how late (irctc1 liveTrainStatus). start_day: 0 = started today,
    1 = started yesterday… Returns {"error": reason} when the provider can't say."""
    from services import irctc
    try:
        return {**await irctc.live_status(train_number, start_day), "source": irctc.ATTRIBUTION}
    except irctc.RailError as exc:
        return {"error": str(exc)}


async def search_trains(*, from_station_code: str, to_station_code: str, date: datetime) -> List[Dict[str, Any]]:
    global LAST_ERROR
    cache_key = f"{from_station_code}_{to_station_code}_{date.date().isoformat()}"
    now = time.time()
    hit = _TRAIN_CACHE.get(cache_key)
    if hit and now < hit[0]:
        return hit[1]

    key = os.environ.get("RAPIDAPI_KEY", "")
    raw_rows: List[Dict[str, Any]] = []
    if key:
        raw_rows = await _live(from_station_code, to_station_code, date, key)
    else:
        LAST_ERROR = "RAPIDAPI_KEY is not set"

    if raw_rows:
        _TRAIN_CACHE[cache_key] = (now + 1800, raw_rows)
        return raw_rows

    # Not live: marked as samples so nothing downstream presents them as real trains.
    return [
        {"_sample": True, "train_number": "12432", "train_name": "Rajdhani Express",
         "from_station_code": from_station_code, "to_station_code": to_station_code,
         "dep_time": "15:00", "arr_time": "10:00", "duration_minutes": 1140,
         "classes": [{"class_code": "3A", "price_inr": 1850, "availability": "available"}]},
    ]
