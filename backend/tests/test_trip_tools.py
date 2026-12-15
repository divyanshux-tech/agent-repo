"""Offline tests for trip_tools: cab links, culture data, checklist rules, weather alerts, walk limits."""
import asyncio
import datetime as dt
from urllib.parse import parse_qs, urlparse

from services.providers.geo import STATES, Place
from services.tools import registry, trip_tools


def test_every_state_has_culture_notes():
    missing = [s for s in STATES if s not in trip_tools.CULTURE]
    assert not missing, missing
    for state, info in trip_tools.CULTURE.items():
        if state.startswith("_"):
            continue
        assert info["festivals"] and info["cuisine"] and info["arts"], state
        for f in info["festivals"]:
            assert all(1 <= m <= 12 for m in f["months"]), (state, f["name"])


def test_state_key_handles_official_names():
    assert trip_tools.state_key("National Capital Territory of Delhi") == "delhi"
    assert trip_tools.state_key("Orissa") == "odisha"
    assert trip_tools.state_key("", "Goa") == "goa"
    assert trip_tools.state_key("Nowhere") is None


def test_cab_links_prefill_pickup_and_drop():
    a = {"name": "New Delhi Railway Station", "lat": 28.6430, "lon": 77.2190}
    b = {"name": "Hotel Ajanta", "lat": 28.6448, "lon": 77.2131}
    links = {l["site"]: l for l in trip_tools.cab_links(a, b, "Delhi")}
    uber = parse_qs(urlparse(links["Uber"]["url"]).query)
    assert uber["pickup[latitude]"] == ["28.643"] and uber["dropoff[nickname]"] == ["Hotel Ajanta"]
    ola = parse_qs(urlparse(links["Ola"]["url"]).query)
    assert ola["drop_lat"] == ["28.6448"]
    assert links["Rapido"]["prefilled"] is False
    assert "Namma Yatri" in links


def _fake_geo(monkeypatch, place):
    async def geo(*_a, **_k):
        return place
    monkeypatch.setattr(trip_tools, "geocode", geo)
    monkeypatch.setattr(trip_tools, "geocode_poi", geo)


def test_checklist_flags_permits_and_altitude(monkeypatch):
    _fake_geo(monkeypatch, Place(name="Tawang", lat=27.586, lon=91.859, state="Arunachal Pradesh"))

    async def no_guide(_):
        return {"title": "Tawang", "url": "", "climate": {"months": [{"low_c": -5, "high_c": 8, "rain_mm": 20}] * 12}}

    async def sun(*_a, **_k):
        return {"elevation_m": 3048}

    monkeypatch.setattr(trip_tools.wikivoyage, "city_guide", no_guide)
    monkeypatch.setattr(trip_tools.wikivoyage, "attribution", lambda g: "Wikivoyage")
    monkeypatch.setattr(trip_tools, "sun_and_height", sun)
    res = asyncio.run(registry.run("trip_checklist", {"destination": "Tawang", "start_date": "2027-01-10"}))
    sections = {s["title"]: [i["text"] for i in s["items"]] for s in res.data["sections"]}
    assert any("Inner Line Permit" in t for t in sections["Documents & permits"])
    assert any("High altitude" in t for t in sections["Health"])
    assert any("down jacket" in t.lower() for t in sections["Packing"])
    assert "Inner Line Permit" in res.speak


def test_weather_alerts_pick_severe_days(monkeypatch):
    today = dt.date.today()
    days = [(today + dt.timedelta(days=i)).isoformat() for i in range(3)]

    async def fake_fetch(*_a, **_k):
        return {"daily": {"time": days, "weather_code": [95, 3, 0], "temperature_2m_max": [30, 42, 30],
                          "temperature_2m_min": [20, 28, 20], "precipitation_sum": [70, 0, 0],
                          "wind_gusts_10m_max": [20, 20, 20]}}

    monkeypatch.setattr(trip_tools, "fetch_json", fake_fetch)
    alerts = asyncio.run(trip_tools.weather_alerts(25.0, 80.0, today, 3))
    whats = " ".join(a["what"] for a in alerts)
    assert "Thunderstorms" in whats and "Heavy rain" in whats and "Heatwave" in whats
    assert all(a["date"] in days[:2] for a in alerts)


def test_walk_refuses_long_distances(monkeypatch):
    _fake_geo(monkeypatch, Place(name="Sarnath", lat=25.381, lon=83.024, state="Uttar Pradesh"))
    plan = asyncio.run(trip_tools.plan_walk(25.3109, 83.0107, "Sarnath", "Varanasi"))
    assert plan["too_far"] and plan["steps"] == []


def test_open_document_is_answered_by_the_page():
    from services.agent.live_gateway import BROWSER_TOOLS
    assert "open_document" in BROWSER_TOOLS
    res = asyncio.run(registry.run("open_document", {"query": "train ticket"}))
    assert res.ui_event == "OPEN_DOCUMENT" and res.data["query"] == "train ticket"
