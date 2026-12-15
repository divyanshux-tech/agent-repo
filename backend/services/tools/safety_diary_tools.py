"""
Agent tools for the Safety & SOS page (services/safety_service.py) and Safarnama, the photo diary that becomes a
reel (services/diary_service.py). Shared by the chat agent and the live voice agent.
"""
from __future__ import annotations

from typing import Optional
from urllib.parse import urlencode

from services import diary_service, safety_service
from services.providers.base import ToolResult
from services.tools.registry import Param, registry


@registry.tool(
    "community_safety",
    "What travellers who have been there say about how safe a place felt: average safety and women's-safety "
    "scores (only when at least two real reviews exist), how many reported touts/scams or felt careful after dark, "
    "and their latest tips. Use with safety_check when someone asks 'is X safe', 'kitna safe hai', 'safe for "
    "solo women?'. Never make up a score when this says there aren't enough reviews.",
    tags=["chat", "voice"],
    place=Param("string", "Town, area or attraction, e.g. 'Pushkar'", required=False),
    state=Param("string", "Indian state, e.g. 'Rajasthan'", required=False),
)
async def community_safety(place: Optional[str] = None, state: Optional[str] = None) -> ToolResult:
    s = await safety_service.summary(place=place, state=state, limit=5)
    where = place or state or "there"
    if not s["count"] and not s["gem_count"]:
        speak = (f"No traveller has rated {where} on Safar yet. The Safety & SOS page lets people who have been "
                 f"there leave a rating. In any emergency, dial 112.")
    elif not s["enough"]:
        speak = f"Only one traveller has rated {where} so far, not enough for a score. "
        if s["reviews"]:
            speak += f"Their tip: {s['reviews'][0]['tips'][:200]}"
    else:
        speak = f"Travellers rate {where} {s['overall']} out of 5 for safety"
        speak += f", and {s['women']} for women" if s.get("women") else ""
        speak += f", from {s['count']} reviews."
        if s["scams_reported"]:
            speak += f" {s['scams_reported']} mentioned touts or scams."
        if s["after_dark_careful"]:
            speak += f" {s['after_dark_careful']} said to be careful after dark."
        if s["reviews"]:
            speak += f" Latest tip: {s['reviews'][0]['tips'][:180]}"
    return ToolResult(data={**s, "page": f"/safety?place={place or state or ''}"}, speak=speak,
                      attribution=["Safety reviews by Safar travellers"])


@registry.tool(
    "share_safety_review",
    "Save the user's own safety rating of a place they have visited, so other travellers benefit. Only call after "
    "the user has said they've been there AND given at least an overall 1-5 rating and a tip in their own words; "
    "ask for missing pieces first. Never invent any part of the review.",
    tags=["chat", "voice"],
    place=Param("string", "The place they visited", required=True),
    rating=Param("integer", "Overall safety 1-5, as the user said it", required=True),
    tips=Param("string", "Their tip or experience, in their words (15+ characters)", required=True),
    state=Param("string", "Indian state", required=False),
    women_safety=Param("integer", "Safety for women 1-5, only if the user said it", required=False),
    scams=Param("string", "none | minor | yes  (touts or scams they met)", required=False),
    after_dark=Param("string", "fine | careful | avoid", required=False),
)
async def share_safety_review(place: str, rating: int, tips: str, state: Optional[str] = None,
                              women_safety: Optional[int] = None, scams: Optional[str] = None,
                              after_dark: Optional[str] = None) -> ToolResult:
    try:
        review = safety_service.ReviewIn(place=place, state=state or "", rating=rating, women_safety=women_safety,
                                         scams=scams or "none", after_dark=after_dark or "careful", tips=tips,
                                         author="Shared via Safar")
        # the agent can't see the caller's IP here: rate-limit per place instead of one shared bucket for everyone
        saved = await safety_service.submit(review, owner="agent", ip=f"agent:{safety_service._norm(place)}")
    except Exception as exc:  # noqa: BLE001  validation or rate limit: tell the user plainly
        return ToolResult(data={"saved": False, "error": str(exc)[:200]},
                          speak="I couldn't save that review: " + str(exc).split("\n")[0][:140])
    return ToolResult(data={"saved": True, "review": saved},
                      speak=f"Thank you, your safety review of {place} is saved and other travellers will see it on the Safety page.")


@registry.tool(
    "travel_diary",
    "Safarnama: turn a finished trip into a travel diary and a music reel. Writes a title, one caption per stop and "
    "a short travelogue from the places the user lists, and points them to /safarnama to add photos, pick a look "
    "(trending reel, 35mm film, polaroid, gallery), size (9:16, 4:5, 1:1, 16:9) and a soundtrack, then download the "
    "video or share a link and QR code. Use for 'mera trip ka reel banao', 'write captions for my Rajasthan trip', "
    "'travel diary'.",
    tags=["chat", "voice"],
    places=Param("string", "The stops in order, comma separated, e.g. 'Amer Fort, Hawa Mahal, Jaisalmer dunes'", required=True),
    title=Param("string", "Trip title if the user gave one", required=False),
    travellers=Param("string", "Who travelled, e.g. 'Aarav & Meera'", required=False),
    language=Param("string", "en | hinglish", required=False),
)
async def travel_diary(places: str, title: Optional[str] = None, travellers: Optional[str] = None,
                       language: Optional[str] = None) -> ToolResult:
    stops = [p.strip() for p in places.split(",") if p.strip()][:24]
    out = await diary_service.compose(stops, title or "", travellers or "", "warm", language or "en")
    url = "/safarnama?" + urlencode([("stop", s) for s in stops[:12]])
    speak = f"Here's your Safarnama, \"{out['title']}\". {out.get('story', '')[:400]} " \
            f"Open Safarnama to add your photos and I'll cut them into a reel with music."
    return ToolResult(data={**out, "stops": stops, "url": url}, speak=speak, ui_event="SHOW_DIARY")
