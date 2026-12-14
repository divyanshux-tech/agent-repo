"""
Road routing via OSRM (public demo server — free, keyless, fair use).

Gives distance and driving time between two places, plus a rough
comparison of how else you could make the trip. The public server only
offers the driving profile; walking/cycling estimates are derived.
"""
from __future__ import annotations

from services.providers.base import ProviderUnavailable, cached, fetch_json

OSRM = "https://router.project-osrm.org/route/v1/driving"
ATTRIBUTION = "Routing © OSRM, map data © OpenStreetMap contributors"
ROUTE_TTL = 24 * 3600


async def drive_route(a_lat: float, a_lon: float, b_lat: float, b_lon: float) -> dict:
    url = f"{OSRM}/{a_lon},{a_lat};{b_lon},{b_lat}"

    async def load():
        data = await fetch_json(url, params={"overview": "simplified", "geometries": "geojson", "steps": "false"}, provider="osrm")
        if data.get("code") != "Ok" or not data.get("routes"):
            raise ProviderUnavailable(f"osrm: {data.get('code', 'no route')}")
        r = data["routes"][0]
        return {
            "distance_km": round(r["distance"] / 1000, 1),
            "duration_min": round(r["duration"] / 60),
            "geometry": r.get("geometry"),
        }

    return await cached(f"osrm:{a_lat:.4f},{a_lon:.4f}:{b_lat:.4f},{b_lon:.4f}", ROUTE_TTL, load)


def mode_estimates(distance_km: float, drive_min: int | None = None) -> list[dict]:
    """Rough door-to-door comparison of travel modes for an Indian trip.

    Estimates only, clearly labelled; live fares/timetables come from the
    train/flight tools.
    """
    out = []
    if distance_km <= 8:
        out.append({"mode": "walk / auto-rickshaw", "time_min": round(distance_km / 4.5 * 60) if distance_km <= 3 else round(distance_km / 20 * 60 + 5), "cost_inr": [0, round(30 + distance_km * 18)]})
    if distance_km <= 60:
        out.append({"mode": "cab (app)", "time_min": round(distance_km / 25 * 60 + 8), "cost_inr": [round(60 + distance_km * 14), round(90 + distance_km * 22)]})
        out.append({"mode": "city bus / metro", "time_min": round(distance_km / 18 * 60 + 12), "cost_inr": [10, round(15 + distance_km * 1.5)]})
    if distance_km > 60:
        out.append({"mode": "bus (state / private)", "time_min": round(distance_km / 45 * 60), "cost_inr": [round(distance_km * 1.2), round(distance_km * 3.0)]})
        out.append({"mode": "train (sleeper → 3AC)", "time_min": round(distance_km / 55 * 60), "cost_inr": [round(distance_km * 0.45), round(distance_km * 1.6)]})
        out.append({"mode": "self-drive / taxi", "time_min": drive_min or round(distance_km / 50 * 60), "cost_inr": [round(distance_km * 9), round(distance_km * 14)]})
    if distance_km > 350:
        out.append({"mode": "flight (economy, incl. airport time)", "time_min": round(distance_km / 700 * 60 + 150), "cost_inr": [round(2500 + distance_km * 2.2), round(4500 + distance_km * 5)]})
    out.sort(key=lambda m: m["cost_inr"][0])
    for i, m in enumerate(out):
        m["cheapest"] = i == 0
    fastest = min(out, key=lambda m: m["time_min"]) if out else None
    for m in out:
        m["fastest"] = m is fastest
        m["estimate"] = True
    return out
