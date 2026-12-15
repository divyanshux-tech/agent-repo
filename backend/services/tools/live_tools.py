"""
Live-data tools for the chat and voice agents: real reviews (Google + Tripadvisor) and bookable
experiences with prices (Tripadvisor tour offers; Viator if a key is set). Each source is optional; with no keys the tools say so plainly.
"""
from __future__ import annotations

from typing import Optional

from services import live_service
from services.providers.base import ToolResult
from services.tools.registry import Param, registry


@registry.tool(
    "place_reviews",
    "Real traveller rating, Tripadvisor ranking and recent reviews for a specific sight or place in India, plus "
    "practical facts (opening hours, entry fee, wheelchair access, visitors per year, heritage status) and photos. "
    "Use when the user asks 'is X worth it', 'how are the reviews', 'what do people say about X'.",
    tags=["chat", "voice"],
    place=Param("string", "The place, e.g. 'Amber Fort' or 'Humayun's Tomb'", required=True),
    city=Param("string", "City or town it is in, e.g. 'Jaipur'"),
)
async def place_reviews(place: str, city: Optional[str] = None) -> ToolResult:
    name = place
    data = await live_service.place(name, city)
    ta, facts = data.get("tripadvisor"), ((data.get("open") or {}).get("facts") or {})
    bits = []
    if ta and ta.get("rating"):
        rank = f", ranked {ta['ranking']}" if ta.get("ranking") else ""
        bits.append(f"{name} is rated {ta['rating']} on Tripadvisor from {ta['count']:,} reviews{rank}.")
    if facts.get("visitors_per_year"):
        bits.append(f"About {facts['visitors_per_year']:,} people visit a year.")
    if facts.get("opening_hours"):
        bits.append(f"Hours: {facts['opening_hours']}.")
    if not bits:
        why = ("Reviews aren't switched on yet (no RapidAPI key on the server)."
               if not data["configured"]["tripadvisor"] else f"I couldn't find reviews for {name} just now.")
        return ToolResult(data=data, speak=why, ui_event="SHOW_REVIEWS" if data.get("open") else None,
                          attribution=(data.get("open") or {}).get("attribution", []))
    attribution = (["Tripadvisor"] if ta else []) + ((data.get("open") or {}).get("attribution") or [])
    return ToolResult(data=data, speak=" ".join(bits), ui_event="SHOW_REVIEWS", attribution=attribution)


@registry.tool(
    "find_experiences",
    "Bookable tours and experiences in an Indian city with real prices (Tripadvisor tour offers, or Viator): "
    "food walks, heritage tours, day trips, safaris, cooking classes. Use for 'tours in X', 'things to book in X'.",
    tags=["chat", "voice"],
    city=Param("string", "City, e.g. 'Jaipur'", required=True),
    query=Param("string", "Optional focus, e.g. 'food walk', 'sunrise', 'Taj Mahal'"),
    sort=Param("string", "Order", enum=["DEFAULT", "RATING", "PRICE"], default="DEFAULT"),
)
async def find_experiences(city: str, query: Optional[str] = None, sort: str = "DEFAULT") -> ToolResult:
    data = await live_service.experiences(city=city, query=query, limit=8, sort=sort)
    products = data.get("products") or []
    if not products:
        cfg = data["configured"]
        msg = ("Bookable experiences aren't switched on yet (no RapidAPI key on the server)."
               if not (cfg["viator"] or cfg["tripadvisor"]) else f"I couldn't find bookable experiences in {city} just now.")
        return ToolResult(data=data, speak=msg)
    top = products[0]
    price = f" from ₹{round(top['price']):,}" if top.get("price") else ""
    speak = (f"Found {len(products)} bookable experiences in {city}. A top pick is {top['title']}{price}"
             + (f", rated {top['rating']:.1f}" if top.get("rating") else "") + ".")
    return ToolResult(data={**data, "city": city}, speak=speak, ui_event="SHOW_EXPERIENCES",
                      attribution=[data.get("source") or "Tripadvisor"])
