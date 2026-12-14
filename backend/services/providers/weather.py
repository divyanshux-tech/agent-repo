"""
Weather from Open-Meteo — free, keyless, no LLM in the loop.

The tool layer needs plain numbers plus a short spoken line; the older
services/weather_service.py also asks an LLM for a summary, which is too
slow for live voice.
"""
from __future__ import annotations

from typing import List

from services.providers.base import cached, fetch_json

FORECAST = "https://api.open-meteo.com/v1/forecast"
ATTRIBUTION = "Weather data by Open-Meteo.com (CC BY 4.0)"
WEATHER_TTL = 30 * 60

# WMO weather codes → short label
_WMO = {
    0: "clear", 1: "mostly clear", 2: "partly cloudy", 3: "overcast",
    45: "fog", 48: "fog", 51: "light drizzle", 53: "drizzle", 55: "heavy drizzle",
    61: "light rain", 63: "rain", 65: "heavy rain", 66: "freezing rain", 67: "freezing rain",
    71: "light snow", 73: "snow", 75: "heavy snow", 77: "snow grains",
    80: "rain showers", 81: "rain showers", 82: "violent showers",
    85: "snow showers", 86: "snow showers", 95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with hail",
}


def describe(code) -> str:
    return _WMO.get(int(code) if code is not None else -1, "unknown")


def packing_tips(days: List[dict]) -> List[str]:
    tips = []
    if any((d.get("rain_chance") or 0) >= 50 for d in days):
        tips.append("Umbrella or rain jacket")
    if any((d.get("max_c") or 0) >= 33 for d in days):
        tips.append("Light cotton clothes, sunscreen, water bottle")
    if any((d.get("min_c") if d.get("min_c") is not None else 99) <= 12 for d in days):
        tips.append("Warm layers for the evenings")
    if any((d.get("uv") or 0) >= 8 for d in days):
        tips.append("Hat and sunglasses (very high UV)")
    return tips


async def forecast(lat: float, lon: float, days: int = 5) -> dict:
    days = max(1, min(int(days), 14))

    async def load():
        data = await fetch_json(FORECAST, params={
            "latitude": lat, "longitude": lon, "timezone": "auto", "forecast_days": days,
            "current": "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
            "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max",
        }, provider="open-meteo")
        d = data.get("daily", {})
        out_days = []
        for i, date in enumerate(d.get("time", [])):
            out_days.append({
                "date": date,
                "condition": describe((d.get("weather_code") or [None])[i]),
                "max_c": (d.get("temperature_2m_max") or [None])[i],
                "min_c": (d.get("temperature_2m_min") or [None])[i],
                "rain_chance": (d.get("precipitation_probability_max") or [None])[i],
                "uv": (d.get("uv_index_max") or [None])[i],
            })
        cur = data.get("current", {})
        return {
            "current": {
                "temp_c": cur.get("temperature_2m"),
                "feels_like_c": cur.get("apparent_temperature"),
                "humidity": cur.get("relative_humidity_2m"),
                "wind_kmh": cur.get("wind_speed_10m"),
                "condition": describe(cur.get("weather_code")),
            },
            "days": out_days,
            "packing": packing_tips(out_days),
            "timezone": data.get("timezone"),
        }

    return await cached(f"wx:{round(lat, 2)}:{round(lon, 2)}:{days}", WEATHER_TTL, load)
