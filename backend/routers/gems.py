"""
/api/v2/gems: hidden gems shared by travellers (see services/gems_service.py).

GET  /               list, filter by state / category / text, or near a point
GET  /{slug}         one gem
POST /               submit: multipart form with `data` (JSON, GemIn) and 3-4 `photos`
POST /{slug}/helpful "this helped me"
POST /{slug}/report  flag a wrong or unsafe listing (5 reports hide it)
GET  /photo/{path}   locally stored photos (dev without Supabase Storage)
"""
import json
from typing import List, Optional

from fastapi import APIRouter, File, Form, Header, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import ValidationError

from services import gems_service as gems
from services.auth import client_ip, identify
from services.providers.geo import geocode

router = APIRouter(tags=["Hidden gems"])


@router.get("")
async def list_gems(state: Optional[str] = Query(None, max_length=60), q: Optional[str] = Query(None, max_length=80),
                    category: Optional[str] = Query(None, max_length=20),
                    lat: Optional[float] = Query(None, ge=-90, le=90), lon: Optional[float] = Query(None, ge=-180, le=180),
                    place: Optional[str] = Query(None, max_length=80),
                    radius_km: float = Query(150, ge=5, le=1000), limit: int = Query(60, ge=1, le=200)):
    if place and lat is None:
        # "gems near Chikkamagaluru": nearest within the radius, plus the rest of its state
        try:
            loc = await geocode(place)
        except Exception:  # noqa: BLE001  geocoder down: fall back to the state filter
            loc = None
        if loc:
            items = await gems.near(loc.lat, loc.lon, state=state or loc.state, radius_km=radius_km, limit=limit)
            return {"gems": items, "categories": gems.CATEGORIES, "center": {"lat": loc.lat, "lon": loc.lon}}
    items = await gems.list_gems(state=state, q=q, category=category, lat=lat, lon=lon, radius_km=radius_km, limit=limit)
    return {"gems": items, "categories": gems.CATEGORIES}


@router.get("/photo/{path:path}")
async def photo(path: str):
    p = gems.local_photo(path)
    if not p:
        raise HTTPException(404, "Photo not found")
    return FileResponse(p, headers={"Cache-Control": "public, max-age=604800"})


@router.get("/{slug}")
async def one(slug: str):
    g = await gems.get_gem(slug)
    if not g:
        raise HTTPException(404, "We couldn't find that hidden gem.")
    nearby = [x for x in await gems.near(g["lat"], g["lon"], radius_km=250, limit=5) if x["slug"] != slug][:4]
    return {"gem": g, "nearby": nearby}


@router.post("")
async def submit(request: Request, data: str = Form(...), photos: List[UploadFile] = File(...),
                 authorization: Optional[str] = Header(None), x_device_id: Optional[str] = Header(None)):
    ip = client_ip(request.headers, request.client.host if request.client else None)
    who = await identify(authorization, x_device_id, ip)
    try:
        gem = gems.GemIn.model_validate(json.loads(data))
    except (ValueError, ValidationError) as exc:
        errors = getattr(exc, "errors", lambda: [])()
        detail = "; ".join(f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in errors[:4]) or "Invalid details."
        raise HTTPException(422, detail)
    blobs = [await f.read(gems.MAX_PHOTO_BYTES + 1) for f in photos[: gems.MAX_PHOTOS + 1]]
    try:
        saved = await gems.submit(gem, blobs, owner=who.owner, ip=ip)
    except gems.GemError as exc:
        raise HTTPException(exc.status, str(exc))
    return {"gem": saved}


@router.post("/{slug}/helpful")
async def helpful(slug: str):
    return {"helpful_count": await gems.bump(slug, "helpful_count")}


@router.post("/{slug}/report")
async def report(slug: str):
    await gems.bump(slug, "report_count")
    return {"ok": True}
