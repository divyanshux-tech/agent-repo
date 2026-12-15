"""
Viator Partner API (v2): bookable tours and experiences with real prices, ratings and photos.

Key: VIATOR_API_KEY (free affiliate signup at partnerresources.viator.com; "Basic access" covers
everything here). VIATOR_BASE_URL defaults to production; use https://api.sandbox.viator.com/partner
while testing with a sandbox key.

Display rules this module follows (Viator partner terms):
  * every product shows its title, a photo, average rating, review count and "from" price;
  * every product links to its `productUrl` unchanged: the tracking parameters (pid, mcid,
    medium=api) are what credit the booking to you;
  * the booking itself happens on Viator, so nothing here touches payments.

Endpoints used: GET /v1/taxonomy/destinations (cached 7 days), POST /products/search (cached 6 h).
Field names are from Viator's v2 docs; anything optional is parsed defensively.
"""
from __future__ import annotations

import os
from typing import List, Optional

from services.providers.base import ProviderUnavailable, cached, fetch_json, norm

ATTRIBUTION = "Viator"
TAXONOMY_TTL = 7 * 24 * 3600
PRODUCTS_TTL = 6 * 3600


def _key() -> str:
    return os.environ.get("VIATOR_API_KEY", "")


def _base() -> str:
    return (os.environ.get("VIATOR_BASE_URL") or "https://api.viator.com/partner").rstrip("/")


def configured() -> bool:
    return bool(_key())


def _headers() -> dict:
    return {
        "exp-api-key": _key(),
        "Accept": "application/json;version=2.0",
        "Accept-Language": "en-US",
        "Content-Type": "application/json",
    }


async def _destinations() -> List[dict]:
    """Viator destinations inside India: [{id, name, type, parent}]."""
    async def load():
        data = await fetch_json(f"{_base()}/v1/taxonomy/destinations", headers=_headers(), provider="viator",
                                timeout=20.0)
        rows = data.get("destinations") or data.get("data") or []
        india = next((d for d in rows if norm(d.get("destinationName") or d.get("name") or "") == "india"
                      and (d.get("destinationType") or d.get("type") or "").upper() == "COUNTRY"), None)
        if not india:
            raise ProviderUnavailable("viator: India not found in taxonomy")
        iid = str(india.get("destinationId"))
        out = []
        for d in rows:
            lookup = str(d.get("lookupId") or "")
            if iid in lookup.split("."):
                out.append({"id": str(d.get("destinationId")), "name": d.get("destinationName") or d.get("name") or "",
                            "type": (d.get("destinationType") or d.get("type") or "").upper(),
                            "parent": str(d.get("parentId") or d.get("parentDestinationId") or "")})
        return out

    return await cached("viator:taxonomy:india", TAXONOMY_TTL, load)


async def destination_id(*names: Optional[str]) -> Optional[str]:
    """The Viator destination ID for the first name that matches (city first, then state, then India)."""
    dests = await _destinations()
    by_name = {}
    for d in dests:
        by_name.setdefault(norm(d["name"]), d)
    for name in names:
        n = norm(name or "")
        if not n:
            continue
        if n in by_name:
            return by_name[n]["id"]
        # "New Delhi" vs "Delhi", "Bengaluru" vs "Bangalore"
        aliases = {"bengaluru": "bangalore", "bangalore": "bengaluru", "new delhi": "delhi", "delhi": "new delhi",
                   "mumbai": "bombay", "kolkata": "calcutta", "varanasi": "benares", "puducherry": "pondicherry",
                   "pondicherry": "puducherry", "kochi": "cochin", "cochin": "kochi", "gurugram": "gurgaon"}
        alt = aliases.get(n)
        if alt and alt in by_name:
            return by_name[alt]["id"]
        starts = [d for d in dests if norm(d["name"]).startswith(n) or n.startswith(norm(d["name"]) + " ")]
        if starts:
            return starts[0]["id"]
    country = next((d for d in dests if d["type"] == "COUNTRY"), None)
    return country["id"] if country else None


def _image(images: list, width: int = 720) -> Optional[str]:
    if not images:
        return None
    cover = next((i for i in images if i.get("isCover")), images[0])
    variants = sorted(cover.get("variants") or [], key=lambda v: v.get("width") or 0)
    pick = next((v for v in variants if (v.get("width") or 0) >= width), variants[-1] if variants else None)
    return pick.get("url") if pick else None


def _duration(d: dict) -> Optional[str]:
    dur = d.get("duration") or {}
    mins = dur.get("fixedDurationInMinutes") or dur.get("variableDurationFromMinutes")
    upto = dur.get("variableDurationToMinutes")
    if not mins:
        return None

    def fmt(m):
        return f"{m // 60} h {m % 60} min".replace(" 0 min", "") if m >= 60 else f"{m} min"
    return f"{fmt(mins)}–{fmt(upto)}" if upto and upto != mins else fmt(mins)


def _product(p: dict) -> dict:
    reviews = p.get("reviews") or {}
    pricing = p.get("pricing") or {}
    summary = pricing.get("summary") or {}
    flags = p.get("flags") or []
    return {
        "source": "viator",
        "code": p.get("productCode"),
        "title": p.get("title"),
        "description": (p.get("description") or "")[:320],
        "image": _image(p.get("images") or []),
        "rating": reviews.get("combinedAverageRating"),
        "reviews": reviews.get("totalReviews") or 0,
        "price": summary.get("fromPrice"),
        "price_before": summary.get("fromPriceBeforeDiscount"),
        "currency": pricing.get("currency") or "INR",
        "duration": _duration(p),
        "free_cancellation": "FREE_CANCELLATION" in flags,
        "likely_to_sell_out": "LIKELY_TO_SELL_OUT" in flags,
        "special_offer": "SPECIAL_OFFER" in flags,
        "url": p.get("productUrl"),
    }


async def search(city: Optional[str] = None, state: Optional[str] = None, query: Optional[str] = None,
                 limit: int = 8, sort: str = "DEFAULT") -> dict:
    """Experiences in an Indian city/state. `query` filters titles locally (free-text search is not Basic access)."""
    if not configured():
        raise ProviderUnavailable("viator: VIATOR_API_KEY is not set")
    dest = await destination_id(city, state, "India")
    if not dest:
        return {"destination": None, "products": [], "total": 0}
    limit = max(1, min(int(limit), 24))
    fetch_n = 50 if query else limit

    async def load():
        body = {
            "filtering": {"destination": dest},
            "sorting": {"sort": "TRAVELER_RATING", "order": "DESCENDING"} if sort == "RATING"
            else ({"sort": "PRICE", "order": "ASCENDING"} if sort == "PRICE" else {"sort": "DEFAULT"}),
            "pagination": {"start": 1, "count": fetch_n},
            "currency": "INR",
        }
        data = await fetch_json(f"{_base()}/products/search", method="POST", json_body=body, headers=_headers(),
                                provider="viator", timeout=15.0)
        return {"products": [_product(p) for p in (data.get("products") or [])], "total": data.get("totalCount") or 0}

    data = await cached(f"viator:search:{dest}:{sort}:{fetch_n}", PRODUCTS_TTL, load)
    products = data["products"]
    if query:
        words = [w for w in norm(query).split() if len(w) > 2]
        scored = [(sum(w in norm(p["title"] or "") + " " + norm(p["description"]) for w in words), p) for p in products]
        hits = [p for s, p in sorted(scored, key=lambda x: -x[0]) if s > 0]
        products = hits or products
    return {"destination": dest, "products": products[:limit], "total": data["total"]}
