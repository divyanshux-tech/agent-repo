"""
/api/v2/diary: Safarnama, photo diaries that become shareable reels (services/diary_service.py).

POST /compose       Safar writes title, captions and a travelogue from photo labels (JSON)
POST /              publish: multipart `data` (JSON, DiaryIn) + 4-24 `photos`  ->  {diary: {id, ...}}
GET  /mine          the caller's diaries
GET  /photo/{path}  locally stored photos (dev without Supabase Storage)
GET  /{id}          one published diary (public, for the share link / QR code)
"""
import json
from typing import List, Optional

from fastapi import APIRouter, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, ValidationError

from services import diary_service as diary
from services.auth import client_ip, identify

router = APIRouter(tags=["Safarnama"])


class ComposeIn(BaseModel):
    places: List[str] = Field(..., min_length=1, max_length=diary.MAX_PHOTOS)
    title: str = Field("", max_length=70)
    travellers: str = Field("", max_length=60)
    mood: str = Field("warm", max_length=30)
    language: str = Field("en", max_length=10)


@router.post("/compose")
async def compose(body: ComposeIn):
    try:
        return await diary.compose(body.places, body.title, body.travellers, body.mood, body.language)
    except diary.DiaryError as exc:
        raise HTTPException(exc.status, str(exc))


@router.post("")
async def publish(request: Request, data: str = Form(...), photos: List[UploadFile] = File(...),
                  authorization: Optional[str] = Header(None), x_device_id: Optional[str] = Header(None)):
    ip = client_ip(request.headers, request.client.host if request.client else None)
    who = await identify(authorization, x_device_id, ip)
    try:
        d = diary.DiaryIn.model_validate(json.loads(data))
    except (ValueError, ValidationError) as exc:
        errors = getattr(exc, "errors", lambda: [])()
        detail = "; ".join(f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in errors[:4]) or "Invalid diary."
        raise HTTPException(422, detail)
    blobs = [await f.read(diary.MAX_PHOTO_BYTES + 1) for f in photos[: diary.MAX_PHOTOS + 1]]
    try:
        return {"diary": await diary.publish(d, blobs, owner=who.owner, ip=ip)}
    except diary.DiaryError as exc:
        raise HTTPException(exc.status, str(exc))


@router.get("/mine")
async def mine(request: Request, authorization: Optional[str] = Header(None), x_device_id: Optional[str] = Header(None)):
    ip = client_ip(request.headers, request.client.host if request.client else None)
    who = await identify(authorization, x_device_id, ip)
    return {"diaries": await diary.mine(who.owner)}


@router.get("/photo/{path:path}")
async def photo(path: str):
    p = diary.local_photo(path)
    if not p:
        raise HTTPException(404, "Photo not found")
    return FileResponse(p, headers={"Cache-Control": "public, max-age=604800"})


@router.get("/{diary_id}")
async def one(diary_id: str):
    d = await diary.get(diary_id)
    if not d:
        raise HTTPException(404, "We couldn't find that Safarnama.")
    return {"diary": d}
