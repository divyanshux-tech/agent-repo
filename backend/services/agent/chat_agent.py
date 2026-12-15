"""
Chat agent: Gemini function calling over the shared tool registry.

Streams events as dicts:
  {"type": "tool_step", "tool", "message", "status": running|done|error}
  {"type": "tool_result", "tool", "ui_event", "data", "attribution"}
  {"type": "message", "content"}
  {"type": "error", "content"}
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
from typing import Any, AsyncIterator, Dict, List

from services.agent.persona import chat_system_prompt
from services.tools import registry

logger = logging.getLogger(__name__)

# Free tier allows ~5 requests/min per model, so fall through a chain of models.
CHAT_MODELS = [m for m in [
    os.environ.get("GEMINI_CHAT_MODEL", "gemini-3-flash-preview"),
    "gemini-3.1-flash-lite-preview",
    "gemini-flash-lite-latest",
] if m]
MAX_ROUNDS = 5
MAX_HISTORY = 20

TOOL_LABELS = {
    "get_weather": "Checking the weather",
    "find_places": "Looking up places nearby",
    "find_stays": "Finding stays",
    "plan_route": "Working out the route",
    "bus_routes": "Finding bus routes",
    "city_guide": "Reading the city guide",
    "hidden_gems": "Digging for hidden gems",
    "hidden_gem_details": "Reading what travellers shared",
    "browse_hidden_gems": "Browsing traveller-shared gems",
    "best_season": "Checking the best season",
    "safety_check": "Pulling up safety info",
    "community_safety": "Reading travellers' safety reviews",
    "share_safety_review": "Saving your safety review",
    "travel_diary": "Writing your Safarnama",
    "show_panorama": "Loading the 360° view",
    "split_budget": "Splitting the budget",
    "search_flights": "Searching flights",
    "search_trains": "Searching trains",
    "plan_itinerary": "Planning your days",
    "prepare_booking": "Preparing the booking",
    "explore_place": "Opening the place",
    "control_view": "Turning the view",
    "switch_view": "Walking to another viewpoint",
    "street_view": "Opening street-level view",
    "look_around": "Looking around this spot",
    "emergency_sos": "Opening emergency help",
    "export_itinerary_pdf": "Preparing your PDF",
    "phrasebook": "Building a phrasebook",
    "discover_places": "Searching the India map",
    "city_explorer": "Mapping the city",
    "walk_to": "Finding the way on foot",
    "guided_tour": "Preparing the tour",
    "visit_timing": "Checking the best time",
    "book_cab": "Getting cab options",
    "show_map": "Building the map",
    "local_culture": "Looking up local culture",
    "trip_checklist": "Making your checklist",
    "trip_alerts": "Checking for alerts",
    "open_document": "Opening your vault",
    "train_live_status": "Tracking the train",
    "pnr_status": "Checking your PNR",
    "train_schedule": "Getting the timetable",
    "seat_availability": "Checking seats",
    "train_fare": "Getting train fares",
    "station_trains": "Checking the station",
    "find_train": "Finding the train",
    "find_station": "Finding the station",
}

_client = None


def _get_client():
    global _client
    if _client is None:
        from google import genai
        key = os.environ.get("GEMINI_API_KEY")
        if not key:
            raise RuntimeError("GEMINI_API_KEY is not set")
        _client = genai.Client(api_key=key)
    return _client


# Keys that only the browser needs (image URLs, geometry); dropping them keeps tool replies small.
# "scene" is the viewer's payload; tools that open one also return a model-facing summary
# (showing / views / story), so the scene itself never reaches the model.
_MODEL_SKIP = {"geometry", "osm_url", "panorama_url", "preview_url", "file_page", "alternatives", "related",
               "hotspots", "scene"}


def compact(value: Any, max_list: int = 8, max_chars: int = 7000) -> Any:
    """Shrink a tool payload for the model: drop geometry, trim long lists and strings."""
    def walk(v, depth=0):
        if isinstance(v, dict):
            out = {}
            for k, x in v.items():
                if k in _MODEL_SKIP or x in (None, "", []):
                    continue
                if k == "vantages" and isinstance(x, list):  # the model needs view names, not image URLs
                    out["views"] = [s.get("label") for s in x if isinstance(s, dict)][:12]
                elif k == "views" and isinstance(x, list):
                    out[k] = x[:12]
                else:
                    out[k] = walk(x, depth + 1)
            return out
        if isinstance(v, list):
            return [walk(x, depth + 1) for x in v[:max_list]]
        if isinstance(v, str) and len(v) > 600:
            return v[:600] + "…"
        return v
    out = walk(value)
    text = json.dumps(out, ensure_ascii=False, default=str)
    if len(text) > max_chars:
        return {"summary": text[:max_chars] + "…(truncated)"}
    return out


def _history(messages: List[Dict[str, str]]):
    from google.genai import types
    contents = []
    for m in messages[-MAX_HISTORY:]:
        text = (m.get("content") or "").strip()
        if not text:
            continue
        role = "model" if m.get("role") in ("assistant", "agent", "model") else "user"
        contents.append(types.Content(role=role, parts=[types.Part(text=text)]))
    # Gemini needs the conversation to start with a user turn
    while contents and contents[0].role != "user":
        contents.pop(0)
    return contents


async def _generate(client, contents, config):
    """Try each model in turn; skip ones that are rate-limited, retired or erroring."""
    for model in CHAT_MODELS:
        try:
            return await asyncio.wait_for(
                client.aio.models.generate_content(model=model, contents=contents, config=config), 45)
        except Exception as exc:
            logger.warning("chat model %s failed: %s", model, str(exc)[:160])
    return None


# Tools whose answers don't change within hours and aren't personal. A conversation's opening question that only used
# these (or none) is answered from cache for CHAT_CACHE_S, saving the whole multi-round Gemini exchange.
CACHEABLE_TOOLS = {
    "get_weather", "find_places", "find_stays", "plan_route", "bus_routes", "city_guide", "hidden_gems",
    "hidden_gem_details", "browse_hidden_gems", "best_season", "safety_check", "community_safety", "split_budget",
    "plan_itinerary", "phrasebook", "discover_places", "city_explorer", "guided_tour", "visit_timing", "local_culture",
    "train_schedule", "find_train", "find_station", "travel_diary", "show_map", "show_panorama", "explore_place",
    "place_reviews", "find_experiences", "search_flights", "search_trains", "trip_checklist",
}
CHAT_CACHE_S = 6 * 3600


async def run_chat(messages: List[Dict[str, str]], memory: str = "") -> AsyncIterator[dict]:
    """Opening questions with no personal memory (e.g. "Goa mein December mein kya karein?") are cached when every
    tool used is in CACHEABLE_TOOLS; follow-ups, signed-in memory and live/personal tools always go to the model."""
    from services import llm_cache

    users = [m for m in messages if (m.get("content") or "").strip()]
    first = len(users) == 1 and users[0].get("role") == "user" and not (memory or "").strip()
    k = None
    if first:
        text = " ".join(users[0]["content"].lower().split())[:500]
        k = llm_cache.key("chat-open", text, chat_system_prompt())
        cached = llm_cache.get(k)
        if cached:
            for ev in cached:
                yield ev
            return

    events, tools_used = [], set()
    async for ev in _run_chat(messages, memory):
        if ev.get("type") == "tool_step":
            tools_used.add(ev.get("tool"))
        events.append(ev)
        yield ev
    ok = events and events[-1].get("type") == "message" and not any(e.get("type") == "error" for e in events) \
        and not any(e.get("status") == "error" for e in events)
    if k and ok and tools_used <= CACHEABLE_TOOLS:
        llm_cache.put(k, events, CHAT_CACHE_S)


async def _run_chat(messages: List[Dict[str, str]], memory: str = "") -> AsyncIterator[dict]:
    """memory: a note about the user's earlier conversations (services.history.recall), or ''."""
    from google.genai import types

    contents = _history(messages)
    if not contents:
        yield {"type": "message", "content": "Hey! Where are you thinking of going?"}
        return

    config = types.GenerateContentConfig(
        system_instruction=chat_system_prompt() + (memory or ""),
        tools=[types.Tool(function_declarations=registry.declarations())],
        automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
        temperature=0.8,
    )
    client = _get_client()

    for _ in range(MAX_ROUNDS):
        resp = await _generate(client, contents, config)
        if resp is None:
            yield {"type": "error", "content": "I'm getting a lot of requests right now. Give me a few seconds and ask again?"}
            return

        calls = resp.function_calls or []
        if not calls:
            yield {"type": "message", "content": (resp.text or "").strip() or "Hmm, let me think about that differently. Could you rephrase?"}
            return

        contents.append(resp.candidates[0].content)
        for c in calls:
            yield {"type": "tool_step", "tool": c.name, "message": TOOL_LABELS.get(c.name, c.name), "status": "running"}

        results = await asyncio.gather(*(registry.run(c.name, dict(c.args or {})) for c in calls))
        parts = []
        for c, result in zip(calls, results):
            failed = isinstance(result.data, dict) and "error" in result.data
            yield {"type": "tool_step", "tool": c.name, "message": TOOL_LABELS.get(c.name, c.name),
                   "status": "error" if failed else "done"}
            if result.ui_event and not failed:
                yield {"type": "tool_result", "tool": c.name, "ui_event": result.ui_event,
                       "data": result.data, "attribution": result.attribution}
            parts.append(types.Part.from_function_response(
                name=c.name, response={"result": compact(result.data), "summary": result.speak}))
        contents.append(types.Content(role="user", parts=parts))

    yield {"type": "message", "content": "That took a few steps. Here's what I found so far on screen. Want me to dig into any of it?"}
