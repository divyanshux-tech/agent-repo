"""
/api/v2/guide — the keyless travel-guide tools over HTTP.

Thin by design: the same registry backs the chat agent and the live voice
agent, so the frontend, chat and voice all get identical answers.
"""
from typing import Any, Dict

from fastapi import APIRouter, Body, HTTPException

from services.tools import registry

router = APIRouter(tags=["Guide"])


@router.get("/tools")
async def list_tools():
    """Gemini-style function declarations for every tool."""
    return {"tools": registry.declarations()}


@router.get("/tours")
async def list_tours():
    """The curated 360° tours (data/vr_tours.json) as cards for the /360 page: same data the agents tour from."""
    from services.providers import tours
    out = []
    for t in tours.load():
        cover = (t.get("vantages") or [{}])[0].get("url", "")
        out.append({
            "id": t["id"], "name": t["name"], "region": t.get("region", ""), "category": t.get("category", ""),
            "lat": t.get("lat"), "lon": t.get("lon"), "description": t.get("description", ""),
            "tagline": (t.get("story") or {}).get("tagline", ""), "views": len(t.get("vantages") or []),
            "highlights": (t.get("highlights") or [])[:4],
            "cover": tours.commons_thumb(cover, 1280) if cover else "",
        })
    return {"tours": out}


@router.get("/tours/{tour_id}")
async def one_tour(tour_id: str):
    from services.providers import tours
    t = next((x for x in tours.load() if x["id"] == tour_id), None)
    if not t:
        raise HTTPException(status_code=404, detail="Unknown tour")
    return {"scene": tours.scene_from_tour(t)}


@router.post("/tools/{name}")
async def run_tool(name: str, args: Dict[str, Any] = Body(default_factory=dict)):
    if registry.get(name) is None:
        raise HTTPException(status_code=404, detail=f"Unknown tool '{name}'")
    result = await registry.run(name, args)
    return result.to_dict()
