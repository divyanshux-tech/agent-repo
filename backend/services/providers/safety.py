"""
Safety check for a destination — static national helplines (always
available) plus nearest police / hospital / pharmacy from OpenStreetMap and
the 'Stay safe' notes from Wikivoyage.

No free official advisory API exists for Indian cities, so this never
claims a crime 'score'; it gives facts and sources.
"""
from __future__ import annotations

import asyncio
from typing import List

from services.providers import osm, wikivoyage
from services.providers.base import ProviderUnavailable

EMERGENCY_NUMBERS: List[dict] = [
    {"service": "All emergencies (police, fire, ambulance)", "number": "112"},
    {"service": "Police", "number": "100"},
    {"service": "Ambulance", "number": "108"},
    {"service": "Fire", "number": "101"},
    {"service": "Women helpline", "number": "1091"},
    {"service": "Tourist helpline (24x7, multilingual)", "number": "1363"},
    {"service": "Railway helpline (Rail Madad)", "number": "139"},
    {"service": "Road accident / highway emergency", "number": "1033"},
    {"service": "Cyber fraud", "number": "1930"},
]

GENERAL_TIPS = [
    "Use prepaid or app-based taxis; agree on auto fares or insist on the meter.",
    "Keep digital and paper copies of ID; foreigners should carry passport and visa copies.",
    "Drink sealed bottled or filtered water; eat where food is cooked fresh in front of you.",
    "Avoid isolated ghats, beaches and trails after dark; share live location with someone.",
    "Book stays and tours through verified apps or the state tourism board.",
]


async def safety_brief(lat: float, lon: float, place: str) -> dict:
    async def near(kind: str):
        try:
            return (await osm.find_places(kind, lat, lon, radius_m=5000, limit=4))
        except ProviderUnavailable:
            return []

    async def notes():
        if not place:  # a bare GPS point (SOS panel): no town to look up
            return "", "", None
        try:
            guide = await wikivoyage.city_guide(place)
            return guide.get("stay_safe") or "", guide.get("stay_healthy") or "", wikivoyage.attribution(guide)
        except ProviderUnavailable:
            return "", "", None

    police, hospitals, pharmacies, (stay_safe, stay_healthy, wv_attr) = await asyncio.gather(
        near("police"), near("hospital"), near("pharmacy"), notes()
    )
    attribution = [osm.ATTRIBUTION] + ([wv_attr] if wv_attr else [])
    return {
        "place": place,
        "emergency_numbers": EMERGENCY_NUMBERS,
        "nearest": {"police": police, "hospitals": hospitals, "pharmacies": pharmacies},
        "local_notes": stay_safe[:1500],
        "health_notes": stay_healthy[:800],
        "general_tips": GENERAL_TIPS,
        "attribution": attribution,
    }
