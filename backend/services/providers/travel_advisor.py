"""
Tripadvisor data through the RapidAPI "Travel Advisor" API (apidojo): rating, review count,
ranking ("#3 of 45 things to do in Agra"), a photo and recent reviews for attractions.

Key: RAPIDAPI_KEY (already used for Indian Rail) + subscribe to "Travel Advisor" on RapidAPI.
Host override: TRAVEL_ADVISOR_HOST (default travel-advisor.p.rapidapi.com).

Caveats, also written in docs/LIVE_DATA.md:
  * this is an unofficial third-party API, not Tripadvisor's own Content API; it can change or
    disappear without notice and its terms are Tripadvisor's to enforce. Everything here is
    best-effort: on any failure the site simply shows the Google/Viator data alone;
  * the response shapes are not documented publicly, so every field is read defensively;
  * we always link back to the Tripadvisor page and label the data "Tripadvisor".

Endpoints used: GET /attractions/list-in-boundary (bbox around the geocoded place),
GET /reviews/list (best-effort). Cached 6 h to stay inside the free quota.
"""
from __future__ import annotations

import os
import re
from typing import Optional

from services.providers.base import ProviderUnavailable, cached, fetch_json, norm

ATTRIBUTION = "Tripadvisor (via RapidAPI)"
TTL = 6 * 3600


def _host() -> str:
    return os.environ.get("TRAVEL_ADVISOR_HOST", "travel-advisor.p.rapidapi.com")


def configured() -> bool:
    return bool(os.environ.get("RAPIDAPI_KEY")) and os.environ.get("TRAVEL_ADVISOR_ENABLED", "1") != "0"


def _headers() -> dict:
    return {"x-rapidapi-key": os.environ.get("RAPIDAPI_KEY", ""), "x-rapidapi-host": _host()}


def _num(v) -> Optional[float]:
    try:
        return float(str(v).replace(",", ""))
    except (TypeError, ValueError):
        return None


def _photo(item: dict) -> Optional[str]:
    imgs = ((item.get("photo") or {}).get("images") or {})
    for size in ("large", "medium", "original", "small"):
        url = (imgs.get(size) or {}).get("url")
        if url:
            return url
    return None


def _words(s: str) -> set:
    return {w for w in re.findall(r"[a-z0-9]+", norm(s)) if len(w) > 2 and w not in {"the", "and", "temple", "fort"}}


def _match(name: str, items: list) -> Optional[dict]:
    want, want_words = norm(name), _words(name)
    best, best_score = None, 0.0
    for it in items:
        n = norm(it.get("name") or "")
        if not n:
            continue
        if n == want:
            return it
        overlap = len(want_words & _words(n)) / max(1, len(want_words))
        score = overlap + (0.3 if want in n or n in want else 0)
        if score > best_score:
            best, best_score = it, score
    return best if best_score >= 0.6 else None


async def attractions_near(lat: float, lon: float, span: float = 0.12) -> list:
    """Raw attraction rows in a box around a point (cached)."""
    if not configured():
        raise ProviderUnavailable("tripadvisor: RAPIDAPI_KEY is not set")
    key = f"ta:box:{round(lat, 2)}:{round(lon, 2)}:{span}"

    async def load():
        try:
            data = await fetch_json(f"https://{_host()}/attractions/list-in-boundary", headers=_headers(),
                                    provider="tripadvisor", timeout=15.0, params={
                                        "bl_latitude": lat - span, "tr_latitude": lat + span,
                                        "bl_longitude": lon - span, "tr_longitude": lon + span,
                                        "limit": 30, "currency": "INR", "lunit": "km", "lang": "en_IN"})
        except ProviderUnavailable as exc:
            if "rate limited" in str(exc):
                raise
            # older/newer plan without the boundary endpoint: same rows by point and radius
            data = await fetch_json(f"https://{_host()}/attractions/list-by-latlng", headers=_headers(),
                                    provider="tripadvisor", timeout=15.0, params={
                                        "latitude": lat, "longitude": lon, "distance": max(5, round(span * 111)),
                                        "limit": 30, "currency": "INR", "lunit": "km", "lang": "en_IN"})
        return [r for r in (data.get("data") or []) if isinstance(r, dict) and r.get("name")]

    return await cached(key, TTL, load)


async def _reviews(location_id: str, limit: int = 5) -> list:
    async def load():
        data = await fetch_json(f"https://{_host()}/reviews/list", headers=_headers(), provider="tripadvisor",
                                timeout=15.0, params={"location_id": location_id, "limit": limit,
                                                      "currency": "INR", "lang": "en_IN"})
        out = []
        for r in data.get("data") or []:
            if not isinstance(r, dict) or not r.get("text"):
                continue
            user = r.get("user") or {}
            out.append({
                "rating": _num(r.get("rating")), "title": r.get("title"), "text": r.get("text"),
                "when": r.get("published_date") or r.get("travel_date"), "author": user.get("username") or "Tripadvisor member",
                "trip_type": r.get("trip_type"), "url": r.get("url") or r.get("web_url"),
            })
        return out

    try:
        return await cached(f"ta:reviews:{location_id}:{limit}", TTL, load)
    except ProviderUnavailable:
        return []


async def lookup(name: str, lat: float, lon: float, with_reviews: bool = True) -> Optional[dict]:
    """Tripadvisor summary for a named attraction near a point, or None if it can't be matched."""
    items = await attractions_near(lat, lon)
    it = _match(name, items)
    if not it:
        # the point may be the city centre and the sight further out
        items = await attractions_near(lat, lon, span=0.4)
        it = _match(name, items)
    if not it:
        return None
    loc_id = str(it.get("location_id") or "")
    awards = [a.get("display_name") for a in (it.get("awards") or []) if isinstance(a, dict) and a.get("display_name")]
    return {
        "source": "tripadvisor",
        "id": loc_id,
        "name": it.get("name"),
        "rating": _num(it.get("rating")),
        "count": int(_num(it.get("num_reviews")) or 0),
        "ranking": it.get("ranking"),
        "photo": _photo(it),
        "awards": awards[:3],
        "subcategory": [s.get("name") for s in (it.get("subcategory") or []) if isinstance(s, dict)][:3],
        "url": it.get("web_url"),
        "reviews": (await _reviews(loc_id)) if (with_reviews and loc_id) else [],
        "attribution": ATTRIBUTION,
    }


def _price(v) -> Optional[float]:
    """'₹1,234' / 'INR 1,234.50' / 1234 → 1234.0"""
    if isinstance(v, (int, float)):
        return float(v)
    m = re.search(r"\d[\d,]*(?:\.\d+)?", str(v or ""))
    return float(m.group(0).replace(",", "")) if m else None


def _offers(it: dict) -> list:
    """Bookable tours Tripadvisor attaches to an attraction (its offer_group), shaped like our products."""
    group = it.get("offer_group") or {}
    out = []
    for o in group.get("offer_list") or []:
        if not isinstance(o, dict) or not (o.get("title") and o.get("url")):
            continue
        price_text = o.get("rounded_up_price") or o.get("price")
        out.append({
            "source": "tripadvisor",
            "code": str(o.get("product_code") or o.get("url")),
            "title": o.get("title"),
            "description": (o.get("description") or "")[:320],
            "image": o.get("image_url"),
            "rating": None,
            "reviews": 0,
            "price": _price(price_text),
            "price_text": price_text,
            "price_before": None,
            "currency": "INR",
            "duration": None,
            "free_cancellation": "cancel" in str(o.get("offer_type") or "").lower(),
            "likely_to_sell_out": False,
            "partner": o.get("partner"),
            "category": o.get("primary_category"),
            "attraction": it.get("name"),
            "url": o.get("url"),
        })
    return out


async def tours_near(lat: float, lon: float, query: Optional[str] = None, limit: int = 8) -> list:
    """Bookable tours around a point, from the offers on nearby attractions. Uses the same cached rows,
    so it costs no extra API calls after the reviews section has loaded."""
    items = await attractions_near(lat, lon, span=0.25)
    tours, seen = [], set()
    for it in sorted(items, key=lambda r: -(_num(r.get("num_reviews")) or 0)):
        for t in _offers(it):
            if t["code"] in seen:
                continue
            seen.add(t["code"])
            tours.append(t)
    if query:
        words = [w for w in norm(query).split() if len(w) > 2]
        scored = [(sum(w in norm(f"{t['title']} {t['description']} {t['attraction']}") for w in words), t) for t in tours]
        hits = [t for s, t in sorted(scored, key=lambda x: -x[0]) if s > 0]
        tours = hits or tours
    return tours[:limit]


async def top_near(lat: float, lon: float, limit: int = 10) -> list:
    """Most-reviewed attractions around a point: the 'popular here' list."""
    items = await attractions_near(lat, lon, span=0.25)
    rows = [{
        "id": str(it.get("location_id") or ""), "name": it.get("name"), "rating": _num(it.get("rating")),
        "count": int(_num(it.get("num_reviews")) or 0), "ranking": it.get("ranking"), "photo": _photo(it),
        "url": it.get("web_url"),
    } for it in items]
    rows.sort(key=lambda r: -r["count"])
    return rows[:limit]
