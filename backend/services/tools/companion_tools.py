"""
Companion tools for being *there*: walkable street view, "what's around me" on
screen, emergency SOS, the itinerary PDF, and a phrasebook for the language barrier.

look_around and export_itinerary_pdf need the page itself (where the viewer is
standing, which plan is open). In live voice they are answered by the browser
(see live_gateway.BROWSER_TOOLS); the versions here are what chat gets.
"""
from __future__ import annotations

import asyncio
import json
import os
from typing import List, Optional

from services.providers import osm, panorama
from services.providers.base import ProviderUnavailable, ToolResult, cached, norm
from services.providers.geo import geocode
from services.tools.registry import Param, registry

COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"]


# ── street view ──────────────────────────────────────────────────────────────
@registry.tool(
    "street_view",
    "Open walkable street-level 360° imagery of a place (like Street View): the user can walk along the streets, "
    "ghats and lanes while you guide. Use for 'galiyon mein ghumao', 'street view dikhao', 'walk me through'.",
    tags=["voice", "chat"],
    place=Param("string", "Place, street or landmark, e.g. 'Assi Ghat, Varanasi'", required=True),
)
async def street_view(place: str) -> ToolResult:
    if not panorama.mapillary_enabled():
        return ToolResult(data={"place": place, "scene": None, "reason": "street_view_not_configured"},
                          speak="Street-level walking isn't switched on in this app yet, so I'll show the best 360° view instead.")
    loc = await geocode(place)
    scene = await panorama.street_view(loc.lat, loc.lon)
    if not scene:
        return ToolResult(data={"place": loc.to_dict(), "scene": None},
                          speak=f"Nobody has captured street-level imagery around {loc.name} yet.")
    scene.update(name=loc.name, city=loc.name, state=loc.state, street=True)
    views = [v["label"] for v in scene["vantages"]]
    return ToolResult(
        data={"place": loc.to_dict(), "scene": scene, "showing": loc.name, "view_kind": "street-level 360",
              "views": views, "can_walk": True},
        speak=f"Opening street level at {loc.name}. Say 'aage chalo' to walk.",
        ui_event="SHOW_PANORAMA", attribution=[panorama.MAPILLARY_ATTRIBUTION],
    )


def _relative(bearing_to: float, heading: Optional[float]) -> str:
    """'ahead', 'on your left'… when we know where the camera faces; else a compass direction."""
    if heading is None:
        return COMPASS[round(bearing_to / 45) % 8]
    d = (bearing_to - heading + 540) % 360 - 180
    if -30 <= d <= 30:
        return "ahead"
    if 30 < d <= 150:
        return "on your right"
    if -150 <= d < -30:
        return "on your left"
    return "behind you"


async def surroundings(lat: float, lon: float, heading: Optional[float] = None) -> dict:
    """Real places within a short walk of the spot on screen, with distance and direction."""
    from services.providers.knowledge import bearing, distance_km

    async def kind(k):
        try:
            return await osm.find_places(k, lat, lon, radius_m=500, limit=8)
        except ProviderUnavailable:
            return []

    groups = await asyncio.gather(kind("attraction"), kind("temple"), kind("food"), kind("viewpoint"))
    seen, out = set(), []
    for label, items in zip(("sight", "place of worship", "food", "viewpoint"), groups):
        for p in items:
            if not p.get("name") or p["name"] in seen or p.get("lat") is None:
                continue
            seen.add(p["name"])
            out.append({
                "name": p["name"], "what": label, "type": p.get("type_label"),
                "metres": round(distance_km(lat, lon, p["lat"], p["lon"]) * 1000),
                "direction": _relative(bearing(lat, lon, p["lat"], p["lon"]), heading),
            })
    out.sort(key=lambda x: x["metres"])
    ahead = [f"{p['name']} ({p['what']}, {p['metres']} m)" for p in out if p["direction"] == "ahead"][:4]
    return {"here": {"lat": round(lat, 5), "lon": round(lon, 5)}, "facing_known": heading is not None,
            "ahead": ahead, "around": out[:10], "attribution": osm.ATTRIBUTION}


@registry.tool(
    "look_around",
    "What is really around the spot shown on screen right now (temples, food, viewpoints) with distance and "
    "direction relative to where the view faces. Use while guiding inside a 360° or street view.",
    tags=["voice"],
)
async def look_around() -> ToolResult:
    return ToolResult(data={"unavailable": "Looking around needs the live voice guide with a view open."},
                      speak="Open a place in live voice and I can tell you what's around.")


# ── safety ───────────────────────────────────────────────────────────────────
@registry.tool(
    "emergency_sos",
    "Open the emergency SOS screen immediately: one tap to call 112 and share live location. Use the moment someone "
    "says they are in danger, hurt, lost, being followed or harassed. Do not ask questions first.",
    tags=["voice", "chat"],
    reason=Param("string", "What is wrong, in a few words"),
)
async def emergency_sos(reason: Optional[str] = None) -> ToolResult:
    return ToolResult(data={"reason": reason or "", "call": "112"},
                      speak="I've opened SOS on your screen. Call 112 now if you're in danger; I'm right here.",
                      ui_event="SHOW_SOS")


@registry.tool(
    "export_itinerary_pdf",
    "Save the itinerary that is open on screen as a PDF. Only after a plan has been made.",
    tags=["voice", "chat"],
)
async def export_itinerary_pdf() -> ToolResult:
    return ToolResult(data={"exporting": True}, speak="Saving your itinerary as a PDF.", ui_event="EXPORT_PDF")


# ── language barrier ─────────────────────────────────────────────────────────
LANG_TAGS = {
    "hindi": "hi-IN", "tamil": "ta-IN", "telugu": "te-IN", "kannada": "kn-IN", "malayalam": "ml-IN",
    "bengali": "bn-IN", "bangla": "bn-IN", "marathi": "mr-IN", "gujarati": "gu-IN", "punjabi": "pa-IN",
    "odia": "or-IN", "oriya": "or-IN", "assamese": "as-IN", "urdu": "ur-IN", "konkani": "kok-IN",
    "nepali": "ne-NP", "english": "en-IN", "kashmiri": "ks-IN", "manipuri": "mni-IN", "khasi": "kha-IN",
}
SITUATIONS = ["greetings", "auto_taxi", "food", "directions", "bargaining", "hotel", "emergency", "temple"]

PHRASE_PROMPT = """You write a travel phrasebook for an Indian traveller.
Language: {language}. Situation: {situation}. The traveller speaks: {base}.
Give {n} short, natural phrases a traveller actually needs in this situation, as locals really say them
(polite, everyday, not textbook). Return JSON only:
{{"language": "{language}", "script": "<script name>", "phrases": [
  {{"meaning": "<in {base}>", "local": "<in {language}, native script>", "say_it": "<easy Roman pronunciation>"}}
]}}"""


async def _phrases(language: str, situation: str, base: str, n: int = 8) -> dict:
    from google.genai import types

    from services.agent.chat_agent import CHAT_MODELS, _get_client

    client = _get_client()
    prompt = PHRASE_PROMPT.format(language=language, situation=situation.replace("_", " "), base=base, n=n)
    last = None
    for model in CHAT_MODELS:
        try:
            resp = await client.aio.models.generate_content(
                model=model, contents=prompt,
                config=types.GenerateContentConfig(response_mime_type="application/json", temperature=0.3))
            data = json.loads(resp.text)
            if isinstance(data.get("phrases"), list) and data["phrases"]:
                return data
        except Exception as exc:  # next model
            last = exc
    raise ProviderUnavailable(f"phrasebook: {type(last).__name__ if last else 'empty'}")


@registry.tool(
    "phrasebook",
    "Useful phrases in a local Indian language for a situation (auto/taxi, food, directions, bargaining, hotel, "
    "emergency, temple, greetings) in native script with easy pronunciation the user can tap to hear. Use for the "
    "language barrier, e.g. 'Chennai mein auto wale se Tamil mein kaise baat karun?'",
    tags=["voice", "chat"],
    language=Param("string", "Language to speak, e.g. Tamil, Bengali, Kannada", required=True),
    situation=Param("string", "Situation", enum=SITUATIONS, default="greetings"),
    traveller_language=Param("string", "What the traveller speaks", default="Hinglish"),
)
async def phrasebook(language: str, situation: str = "greetings", traveller_language: str = "Hinglish") -> ToolResult:
    key = f"phrases:{norm(language)}:{situation}:{norm(traveller_language)}"
    data = await cached(key, 30 * 24 * 3600, lambda: _phrases(language, situation, traveller_language))
    data["tts_lang"] = LANG_TAGS.get(norm(language).split()[0], "")
    data["situation"] = situation
    first = (data.get("phrases") or [{}])[0]
    speak = (f"Here are {situation.replace('_', ' ')} phrases in {language} on your screen — tap any to hear it. "
             f"For example: {first.get('say_it', '')}.")
    return ToolResult(data=data, speak=speak, ui_event="SHOW_PHRASES",
                      attribution=["Phrases generated by AI — check important ones with a local"])
