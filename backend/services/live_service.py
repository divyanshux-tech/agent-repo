"""
Live travel data for the Things-to-do pages and the agent. No LLM, no card-billed APIs:

  * open data (always on, keyless): Wikipedia, Wikidata, Wikimedia Commons photos, OpenStreetMap tags
  * Tripadvisor via RapidAPI "Travel Advisor" (RAPIDAPI_KEY): rating, review count, ranking, reviews
  * Viator Partner API (VIATOR_API_KEY): bookable experiences with live INR prices

Each keyed source is optional: a missing key or a failed call just drops that source.
"""
from __future__ import annotations

import asyncio
import logging
from typing import Optional

from services.providers import openplace, travel_advisor, viator
from services.providers.base import ProviderUnavailable
from services.providers.geo import geocode, geocode_poi

log = logging.getLogger(__name__)


def status() -> dict:
    return {"open_data": True, "tripadvisor": travel_advisor.configured(), "viator": viator.configured()}


async def _point(name: str, city: Optional[str], state: Optional[str]):
    try:
        if city and name and name.lower() != city.lower():
            return await geocode_poi(name, city)
        return await geocode(", ".join(x for x in (name, state) if x))
    except ProviderUnavailable:
        return None


async def _safe(coro, label: str):
    try:
        return await coro
    except ProviderUnavailable as exc:
        log.info("live %s unavailable: %s", label, exc)
        return None
    except Exception:  # a provider changing its shape must never break the page
        log.exception("live %s failed", label)
        return None


async def place(name: str, city: Optional[str] = None, state: Optional[str] = None,
                wiki: Optional[str] = None) -> dict:
    """Everything live about one place: open-data facts and photos, plus Tripadvisor ratings and reviews."""
    point = await _point(name, city, state)
    lat, lon = (point.lat, point.lon) if point else (None, None)
    tasks = {"open": _safe(openplace.details(name, city or state, wiki, lat, lon), "open data")}
    if travel_advisor.configured() and point:
        tasks["tripadvisor"] = _safe(travel_advisor.lookup(name, lat, lon), "tripadvisor")
    results = dict(zip(tasks, await asyncio.gather(*tasks.values())))
    ta = results.get("tripadvisor")
    return {
        "name": name,
        "point": {"lat": lat, "lon": lon} if point else None,
        "open": results.get("open"),
        "tripadvisor": ta,
        "combined": {"rating": ta["rating"], "count": ta["count"]} if ta and ta.get("rating") else None,
        "configured": status(),
    }


# kept for the agent tool and older clients
reviews = place


async def experiences(city: Optional[str] = None, state: Optional[str] = None, query: Optional[str] = None,
                      limit: int = 8, sort: str = "DEFAULT") -> dict:
    """Bookable tours: Viator if a key is set (needs ID verification), otherwise the tour offers that
    Tripadvisor attaches to attractions (same RapidAPI key, no extra signup)."""
    if viator.configured():
        data = await _safe(viator.search(city=city, state=state, query=query, limit=limit, sort=sort), "viator")
        if data and data.get("products"):
            return {**data, "source": "Viator", "configured": status()}
    products = []
    if travel_advisor.configured() and (city or state):
        try:
            point = await geocode(city or state)
        except ProviderUnavailable:
            point = None
        if point:
            products = await _safe(travel_advisor.tours_near(point.lat, point.lon, query, limit), "tripadvisor tours") or []
            if sort == "PRICE":
                products.sort(key=lambda p: p["price"] if p.get("price") is not None else 1e12)
    return {"products": products, "total": len(products), "source": "Tripadvisor", "configured": status()}


async def popular(city: str, limit: int = 10) -> dict:
    """Most-reviewed sights around a city (Tripadvisor)."""
    if not travel_advisor.configured():
        return {"places": [], "configured": status()}
    try:
        point = await geocode(city)
    except ProviderUnavailable:
        return {"places": [], "configured": status()}
    rows = await _safe(travel_advisor.top_near(point.lat, point.lon, limit), "tripadvisor")
    return {"places": rows or [], "configured": status()}
