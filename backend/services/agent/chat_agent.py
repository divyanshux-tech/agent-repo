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
    "best_season": "Checking the best season",
    "safety_check": "Pulling up safety info",
    "show_panorama": "Loading the 360° view",
    "split_budget": "Splitting the budget",
    "search_flights": "Searching flights",
    "search_trains": "Searching trains",
    "plan_itinerary": "Planning your days",
    "prepare_booking": "Preparing the booking",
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


def compact(value: Any, max_list: int = 8, max_chars: int = 7000) -> Any:
    """Shrink a tool payload for the model: drop geometry, trim long lists and strings."""
    def walk(v, depth=0):
        if isinstance(v, dict):
            return {k: walk(x, depth + 1) for k, x in v.items() if k not in ("geometry", "osm_url") and x not in (None, "", [])}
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


async def run_chat(messages: List[Dict[str, str]]) -> AsyncIterator[dict]:
    from google.genai import types

    contents = _history(messages)
    if not contents:
        yield {"type": "message", "content": "Hey! Where are you thinking of going?"}
        return

    config = types.GenerateContentConfig(
        system_instruction=chat_system_prompt(),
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
