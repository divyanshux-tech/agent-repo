"""
Hidden-gem tools for the chat and voice agents, backed by the places travellers share on Safar
(services/gems_service.py). A gem submitted on /hidden-gems is available here within a minute.
"""
from __future__ import annotations

from typing import Optional

from services import gems_service as gems
from services.providers.base import ToolResult
from services.tools.registry import Param, registry

ATTRIBUTION = "Hidden gems shared by Safar travellers"

_SOLO = {"good": "fine for solo women", "ok_with_care": "okay for solo women with care", "avoid": "not advised for solo women"}
_DARK = {"fine": "fine after dark", "stay_in": "best to be back before dark"}
_NET = {"good": "good mobile network", "patchy": "patchy network", "none": "no mobile network"}


def _safety_line(g: dict) -> str:
    s = g.get("safety") or {}
    st = s.get("standards") or {}
    bits = [_SOLO.get(st.get("solo_women")), _DARK.get(st.get("after_dark")), _NET.get(st.get("network"))]
    if st.get("medical_km") is not None:
        bits.append(f"nearest medical help about {round(st['medical_km'])} km")
    head = f"Safety {s['rating']}/5: " if s.get("rating") else "Safety notes: "
    line = head + ", ".join(b for b in bits if b) + "."
    if s.get("notes") and not s.get("rating"):
        line += f" {s['notes'].rstrip('.')}."
    if st.get("permit"):
        line += f" Permit: {st['permit']}."
    return line


@registry.tool(
    "hidden_gem_details",
    "Full details of a hidden gem that travellers shared on Safar: what it is, their review and rating, a safety "
    "rating with standard checks (solo women, after dark, mobile network, nearest medical help, road, permits), "
    "local insights, things to do there, how to reach and the best months. Call this whenever the user names a "
    "lesser-known place or asks about a hidden gem's safety, access or what to do there; it is the community's "
    "first-hand knowledge.",
    tags=["chat", "voice"],
    place=Param("string", "The place's name, e.g. 'Gandikota' or 'Ziro Valley'", required=True),
)
async def hidden_gem_details(place: str) -> ToolResult:
    g = await gems.find(place)
    if not g:
        return ToolResult(
            data={"found": False, "place": place, "share_url": "/hidden-gems/share"},
            speak=(f"No traveller has shared {place} as a hidden gem on Safar yet. I can still look up nearby "
                   f"lesser-known spots, and if you've been there you can add it on the Hidden gems page."))
    by = g.get("submitted_by") or "a Safar traveller"
    who = "Safar's own list" if g.get("source") == "curated" else f"{by}, a traveller"
    review = g.get("review") or {}
    todo = [t["title"] for t in (g.get("things_to_do") or [])[:3]]
    speak = (f"{g['name']} in {g['state']}, shared by {who}. {g.get('tagline') or ''}. "
             + (f"Rated {review['rating']} out of 5. " if review.get("rating") else "")
             + (f"Things to do: {', '.join(todo)}. " if todo else "")
             + _safety_line(g))
    return ToolResult(data={"found": True, "gem": g}, speak=speak.replace(" . ", " "), ui_event="SHOW_GEM",
                      attribution=[ATTRIBUTION])


@registry.tool(
    "browse_hidden_gems",
    "Hidden gems travellers have shared on Safar, by state or type (valley, beach, waterfall, trek, heritage, "
    "village...). Use for 'koi hidden gem batao Karnataka mein', 'offbeat beaches', 'underrated places in the "
    "Northeast'. For gems around a specific town, use hidden_gems instead.",
    tags=["chat", "voice"],
    state=Param("string", "Indian state, e.g. 'Meghalaya'. Leave empty for all of India."),
    category=Param("string", "Type of place", enum=gems.CATEGORIES),
)
async def browse_hidden_gems(state: Optional[str] = None, category: Optional[str] = None) -> ToolResult:
    found = await gems.list_gems(state=state, category=category, limit=12)
    where = state or "India"
    if not found:
        return ToolResult(data={"place": {"name": where}, "gems": []},
                          speak=f"Travellers haven't shared {category + ' ' if category else ''}hidden gems in {where} yet.")
    names = ", ".join(g["name"] for g in found[:4])
    return ToolResult(data={"place": {"name": where}, "gems": [gems.brief(g) for g in found]},
                      speak=f"Hidden gems travellers love in {where}: {names}.", ui_event="SHOW_PLACES",
                      attribution=[ATTRIBUTION])
