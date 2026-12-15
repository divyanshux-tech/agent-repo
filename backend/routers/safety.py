"""
/api/v2/safety: the Safety & SOS page and the agents' safety answers (services/safety_service.py).

GET  /numbers          national helplines
GET  /brief            ?place=  or  ?lat=&lon=   nearest police / hospitals / pharmacies, stay-safe notes, community scores
GET  /reviews          ?place=&state=            community safety summary + latest reviews
POST /reviews          rate how safe a place felt (JSON, ReviewIn)
"""
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Query, Request
from pydantic import ValidationError

from services import safety_service as safety
from services.auth import client_ip, identify

router = APIRouter(tags=["Safety"])


@router.get("/numbers")
async def numbers():
    return {"numbers": safety.NATIONAL_NUMBERS}


@router.get("/brief")
async def brief(place: Optional[str] = Query(None, max_length=90),
                lat: Optional[float] = Query(None, ge=-90, le=90), lon: Optional[float] = Query(None, ge=-180, le=180)):
    if not place and (lat is None or lon is None):
        raise HTTPException(422, "Give a place or a lat/lon.")
    try:
        return await safety.brief(place=place, lat=lat, lon=lon)
    except Exception as exc:  # noqa: BLE001  geocoder / OSM down: the page still has the national numbers
        raise HTTPException(503, f"Couldn't load local safety details right now ({type(exc).__name__}).")


@router.get("/reviews")
async def reviews(place: Optional[str] = Query(None, max_length=90), state: Optional[str] = Query(None, max_length=60),
                  limit: int = Query(20, ge=1, le=60)):
    return await safety.summary(place=place, state=state, limit=limit)


@router.post("/reviews")
async def add_review(request: Request, authorization: Optional[str] = Header(None),
                     x_device_id: Optional[str] = Header(None)):
    ip = client_ip(request.headers, request.client.host if request.client else None)
    who = await identify(authorization, x_device_id, ip)
    try:
        review = safety.ReviewIn.model_validate(await request.json())
    except (ValueError, ValidationError) as exc:
        errors = getattr(exc, "errors", lambda: [])()
        detail = "; ".join(f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in errors[:4]) or "Invalid review."
        raise HTTPException(422, detail)
    try:
        return {"review": await safety.submit(review, owner=who.owner, ip=ip)}
    except safety.SafetyError as exc:
        raise HTTPException(exc.status, str(exc))
