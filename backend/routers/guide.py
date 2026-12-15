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


_POINTS: Dict[str, Any] = {"t": 0.0, "items": []}


@router.get("/map-points")
async def map_points():
    """Everything Safar curates that has coordinates, for the Local insights map: gems, 360 tours, destinations."""
    import json
    import time
    from pathlib import Path
    from services import gems_service as gems
    from services.providers import tours

    if time.time() - _POINTS["t"] < 300 and _POINTS["items"]:
        return {"points": _POINTS["items"]}

    def num(v):
        try:
            return round(float(v), 5)
        except (TypeError, ValueError):
            return None

    out = []
    try:
        for g in await gems.all_gems():
            lat, lon = num(g.get("lat")), num(g.get("lon"))
            if lat is None or lon is None:
                continue
            photo = (g.get("photos") or [None])[0]
            out.append({"id": f"gem:{g.get('slug')}", "layer": "gems", "name": g.get("name"), "lat": lat, "lon": lon,
                        "region": ", ".join(x for x in [g.get("place") or g.get("location") or "", g.get("state") or ""] if x and x not in ("",)),
                        "state": g.get("state") or "", "kind": g.get("category") or "", "about": (g.get("summary") or g.get("description") or "")[:400],
                        "photo": photo if isinstance(photo, str) else (photo or {}).get("url", "") if photo else "",
                        "link": f"/hidden-gems/{g.get('slug')}", "best_time": g.get("best_time") or ""})
    except Exception:  # noqa: BLE001  gems store down: the other layers still show
        pass
    for t in tours.load():
        if t.get("lat") is None:
            continue
        cover = (t.get("vantages") or [{}])[0].get("url", "")
        out.append({"id": f"tour:{t['id']}", "layer": "tours", "name": t["name"], "lat": t["lat"], "lon": t["lon"],
                    "region": t.get("region", ""), "state": (t.get("region") or "").split(",")[0], "kind": t.get("category", ""),
                    "about": t.get("description", ""), "photo": tours.commons_thumb(cover, 640) if cover else "",
                    "link": f"/360?tour={t['id']}", "views": len(t.get("vantages") or [])})
    try:
        dests = json.loads((Path(__file__).resolve().parent.parent / "data" / "destinations.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        dests = []
    for d in dests:
        if d.get("lat") is None:
            continue
        out.append({"id": f"dest:{d['id']}", "layer": "places", "name": d["name"], "lat": d["lat"], "lon": d["lng"],
                    "region": d.get("state", ""), "state": d.get("state", ""), "kind": ", ".join((d.get("tags") or [])[:2]),
                    "about": d.get("summary", ""), "photo": "", "link": f"/things-to-do/{d['id']}"})
    _POINTS.update(t=time.time(), items=out)
    return {"points": out}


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
