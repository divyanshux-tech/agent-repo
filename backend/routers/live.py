"""
/api/v2/live: real facts, photos, ratings, reviews and bookable experiences for the Things-to-do pages.

Open data (Wikipedia, Wikidata, Commons, OpenStreetMap) is always on and keyless. Tripadvisor
(RapidAPI) and Viator are optional. Keys stay on the server.
"""
from typing import Optional

from fastapi import APIRouter, Query

from services import live_service

router = APIRouter(tags=["Live"])


@router.get("/status")
async def status():
    """Which live sources are switched on."""
    return live_service.status()


@router.get("/place")
async def place(name: str = Query(..., min_length=2, max_length=120), city: Optional[str] = Query(None, max_length=80),
                state: Optional[str] = Query(None, max_length=80), wiki: Optional[str] = Query(None, max_length=160)):
    """Open-data facts and photos, plus Tripadvisor rating, ranking and reviews."""
    return await live_service.place(name, city, state, wiki)


# old name, same answer
router.add_api_route("/reviews", place, methods=["GET"], include_in_schema=False)


@router.get("/experiences")
async def experiences(city: Optional[str] = Query(None, max_length=80), state: Optional[str] = Query(None, max_length=80),
                      q: Optional[str] = Query(None, max_length=120), limit: int = Query(8, ge=1, le=24),
                      sort: str = Query("DEFAULT", pattern="^(DEFAULT|RATING|PRICE)$")):
    return await live_service.experiences(city=city, state=state, query=q, limit=limit, sort=sort)


@router.get("/popular")
async def popular(city: str = Query(..., min_length=2, max_length=80), limit: int = Query(10, ge=1, le=20)):
    return await live_service.popular(city, limit)
