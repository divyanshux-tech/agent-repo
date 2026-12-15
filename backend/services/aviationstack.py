import os
import time
import httpx
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any, Tuple
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type

class AviationstackAuthError(Exception): pass
class AviationstackBadRequestError(Exception): pass
class AviationstackRateLimitedError(Exception): pass

# In-memory cache: { "from_to_date": (expiry_timestamp, [raw_rows]) }
_FLIGHT_CACHE: Dict[str, Tuple[float, List[Dict[str, Any]]]] = {}

@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=1, max=4),
    retry=retry_if_exception_type((httpx.TransportError, httpx.HTTPStatusError)),
    reraise=True
)
async def _make_api_call(client: httpx.AsyncClient, url: str) -> httpx.Response:
    res = await client.get(url)
    if res.status_code == 429:
        # Rate limit handled outside
        return res
    if 400 <= res.status_code < 500:
        if res.status_code in (401, 403):
            raise AviationstackAuthError(f"Auth error: {res.text}")
        else:
            raise AviationstackBadRequestError(f"Bad request: {res.text}")
    res.raise_for_status()
    return res

async def flight_status(flight_iata: str) -> Dict[str, Any]:
    """Today's status of one flight (e.g. 6E2134): scheduled/active/landed/cancelled, delay, terminal, gate."""
    key = os.environ.get("AVIATIONSTACK_ACCESS_KEY") or os.environ.get("AVIATIONSTACK_API_KEY", "")
    code = "".join(c for c in str(flight_iata or "").upper() if c.isalnum())[:8]
    if not key:
        return {"error": "AVIATIONSTACK_API_KEY is not set"}
    if len(code) < 3:
        return {"error": "give the flight number, e.g. 6E2134"}
    base_url = os.environ.get("AVIATIONSTACK_BASE_URL", "https://api.aviationstack.com/v1")
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            res = await client.get(f"{base_url}/flights", params={"access_key": key, "flight_iata": code, "limit": 1})
    except httpx.HTTPError as exc:
        return {"error": f"aviationstack: {exc.__class__.__name__}"}
    if res.status_code != 200:
        return {"error": f"aviationstack {res.status_code}"}
    rows = (res.json() or {}).get("data") or []
    if not rows:
        return {"error": f"no flight {code} found today"}
    f = rows[0]
    dep, arr = f.get("departure") or {}, f.get("arrival") or {}
    return {
        "flight": code,
        "airline": (f.get("airline") or {}).get("name"),
        "status": f.get("flight_status"),
        "from": dep.get("iata"), "to": arr.get("iata"),
        "scheduled": dep.get("scheduled"), "estimated": dep.get("estimated"),
        "delay_min": dep.get("delay"),
        "terminal": dep.get("terminal"), "gate": dep.get("gate"),
        "source": "aviationstack",
    }


async def search_flights(
    *,
    from_iata: str,
    to_iata: str,
    date: datetime,
    max_results: int = 10
) -> List[Dict[str, Any]]:
    
    cache_key = f"{from_iata}_{to_iata}_{date.isoformat()}"
    now = time.time()
    
    # Check cache
    if cache_key in _FLIGHT_CACHE:
        expiry, cached_data = _FLIGHT_CACHE[cache_key]
        if now < expiry:
            return cached_data
            
    base_url = os.environ.get("AVIATIONSTACK_BASE_URL", "https://api.aviationstack.com/v1")
    # Support both env var names (AVIATIONSTACK_API_KEY is used in .env)
    key = os.environ.get("AVIATIONSTACK_ACCESS_KEY") or os.environ.get("AVIATIONSTACK_API_KEY", "")
    date_str = date.strftime("%Y-%m-%d")
    
    raw_rows = []
    
    if key:
        url = f"{base_url}/flights?access_key={key}&dep_iata={from_iata}&arr_iata={to_iata}&flight_date={date_str}"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await _make_api_call(client, url)
                if res.status_code == 429:
                    import asyncio
                    await asyncio.sleep(2)
                    res = await _make_api_call(client, url)
                if res.status_code == 200:
                    data = res.json()
                    for flight in data.get("data", [])[:max_results]:
                        dep = flight.get("departure", {})
                        arr = flight.get("arrival", {})
                        f_info = flight.get("flight", {})
                        airline = flight.get("airline", {})
                        
                        dep_time_str = dep.get("scheduled")
                        arr_time_str = arr.get("scheduled")
                        
                        duration_mins = 120
                        if dep_time_str and arr_time_str:
                            try:
                                dt_dep = datetime.fromisoformat(dep_time_str.replace("Z", "+00:00"))
                                dt_arr = datetime.fromisoformat(arr_time_str.replace("Z", "+00:00"))
                                duration_mins = max(1, int((dt_arr - dt_dep).total_seconds() / 60))
                            except Exception:
                                pass
                        
                        raw_rows.append({
                            "flight_iata": f_info.get("iata"),
                            "airline_iata": airline.get("iata"),
                            "dep_iata": dep.get("iata") or from_iata,
                            "arr_iata": arr.get("iata") or to_iata,
                            "dep_time": dep_time_str,
                            "arr_time": arr_time_str,
                            "duration_minutes": duration_mins,
                            "stops": 0,
                            "price_inr": None
                        })
        except Exception as e:
            print(f"Aviationstack failed: {e}")
            pass

    # MOCK FALLBACK IF NO RESULTS
    if not raw_rows:
        import uuid
        dt_start = datetime.combine(date.date(), datetime.strptime("08:00", "%H:%M").time()).replace(tzinfo=timezone.utc)

        # Use realistic price bands for common routes
        PRICE_ESTIMATES = {
            "DEL-GOI": 5200, "GOI-DEL": 5200, "BOM-DEL": 4800, "DEL-BOM": 4800,
            "DEL-COK": 6500, "COK-DEL": 6500, "BOM-GOI": 3200, "GOI-BOM": 3200,
            "DEL-IXL": 7500, "IXL-DEL": 7500, "DEL-SXR": 5800, "SXR-DEL": 5800,
        }
        route_key = f"{from_iata}-{to_iata}"
        base_price = PRICE_ESTIMATES.get(route_key, 5500)

        raw_rows = [
            {
                "_sample": True,
                "flight_iata": "6E" + str(uuid.uuid4().int)[:4],
                "airline_iata": "6E",
                "dep_iata": from_iata,
                "arr_iata": to_iata,
                "dep_time": dt_start.isoformat(),
                "arr_time": (dt_start + timedelta(hours=2, minutes=15)).isoformat(),
                "duration_minutes": 135,
                "stops": 0,
                "price_inr": base_price,
            },
            {
                "_sample": True,
                "flight_iata": "AI" + str(uuid.uuid4().int)[:4],
                "airline_iata": "AI",
                "dep_iata": from_iata,
                "arr_iata": to_iata,
                "dep_time": (dt_start + timedelta(hours=4)).isoformat(),
                "arr_time": (dt_start + timedelta(hours=6, minutes=45)).isoformat(),
                "duration_minutes": 165,
                "stops": 1,
                "price_inr": base_price + 800,
            },
            {
                "_sample": True,
                "flight_iata": "UK" + str(uuid.uuid4().int)[:4],
                "airline_iata": "UK",
                "dep_iata": from_iata,
                "arr_iata": to_iata,
                "dep_time": (dt_start + timedelta(hours=9)).isoformat(),
                "arr_time": (dt_start + timedelta(hours=11, minutes=30)).isoformat(),
                "duration_minutes": 150,
                "stops": 0,
                "price_inr": base_price + 1200,
            }
        ]

    _FLIGHT_CACHE[cache_key] = (now + 3600, raw_rows)
    return raw_rows
