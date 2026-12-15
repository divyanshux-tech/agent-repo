"""Offline tests for the knowledge graph and city explorer logic."""
import pytest

from services.providers import knowledge, panorama
from services.providers.wikiplaces import famous_near as REAL_FAMOUS_NEAR
from services.tools.explore_tools import leg_options, order_route
from services.tools.guide_tools import packing_for


@pytest.fixture
def tiny_graph(monkeypatch):
    nodes = [
        {"id": "Q1", "name": "Charbagh", "name_hi": None, "types": ["railway_station"], "state": "Uttar Pradesh",
         "district": "Lucknow", "lat": 26.832, "lon": 80.922, "popularity": 10, "station_code": "LKO"},
        {"id": "Q2", "name": "Bara Imambara", "name_hi": "बड़ा इमामबाड़ा", "types": ["monument"], "state": "Uttar Pradesh",
         "district": "Lucknow", "lat": 26.869, "lon": 80.913, "popularity": 40},
        {"id": "Q3", "name": "Rumi Darwaza", "name_hi": None, "types": ["monument"], "state": "Uttar Pradesh",
         "district": "Lucknow", "lat": 26.868, "lon": 80.912, "popularity": 30},
        {"id": "Q4", "name": "Baga Beach", "name_hi": None, "types": ["beach"], "state": "Goa",
         "district": "North Goa", "lat": 15.556, "lon": 73.751, "popularity": 20},
    ]
    for attr in ("_by_type", "_grid", "_by_name"):
        monkeypatch.setattr(knowledge, attr, type(getattr(knowledge, attr))(list))
    monkeypatch.setattr(knowledge, "_nodes", [])
    monkeypatch.setattr(knowledge, "PATH", None)
    monkeypatch.setattr(knowledge, "_nodes", nodes)
    for n in nodes:
        for t in n["types"]:
            knowledge._by_type[t].append(n)
        knowledge._grid[knowledge._cell(n["lat"], n["lon"])].append(n)
        knowledge._by_name[knowledge.norm(n["name"])].append(n)
    return nodes


def test_nearby_filters_by_type_and_radius(tiny_graph):
    hits = knowledge.nearby(26.85, 80.92, 10, ["monument"])
    assert [h["name"] for h in hits] == ["Bara Imambara", "Rumi Darwaza"]
    assert all(h["distance_km"] < 10 for h in hits)


def test_discover_by_state_and_category_words(tiny_graph):
    assert [p["name"] for p in knowledge.discover(knowledge.types_for("beaches"), state="goa")] == ["Baga Beach"]
    assert knowledge.discover(knowledge.types_for("beach"), state="Kerala") == []


def test_station_lookup_and_find_by_name(tiny_graph):
    st = knowledge.stations_near(26.85, 80.92, 10)
    assert st[0]["station_code"] == "LKO"
    assert knowledge.find("bara imambara")["id"] == "Q2"


def test_leg_options_cheapest_first_and_metro_only_when_available():
    short = leg_options(0.8, metro=False)
    assert short[0]["mode"] == "walk"
    long_metro = leg_options(9, metro=True)
    assert any(o["mode"] == "metro" for o in long_metro)
    assert not any(o["mode"] == "metro" for o in leg_options(9, metro=False))
    costs = [o["cost_inr"][0] for o in long_metro]
    assert costs == sorted(costs)


def test_order_route_visits_each_stop_once_nearest_first():
    stops = [{"id": "far", "lat": 27.0, "lon": 81.0}, {"id": "near", "lat": 26.84, "lon": 80.93}]
    route = order_route((26.83, 80.92), stops)
    assert [r["id"] for r in route] == ["near", "far"]
    assert route[0]["leg_km"] < route[1]["leg_km"] + 100


def test_packing_for_cold_and_hot_months():
    cold = packing_for(-5, 8, 20)
    assert any("thermal" in p.lower() for p in cold)
    hot = packing_for(26, 40, 5)
    assert any("sunscreen" in p.lower() for p in hot)


@pytest.fixture
def empty_graph_with_osm(monkeypatch):
    """No knowledge_graph.json yet: city_explorer must fall back to OpenStreetMap."""
    from services.providers.geo import Place
    from services.tools import explore_tools

    for attr in ("_by_type", "_grid", "_by_name"):
        monkeypatch.setattr(knowledge, attr, type(getattr(knowledge, attr))(list))
    monkeypatch.setattr(knowledge, "_nodes", [])
    monkeypatch.setattr(knowledge, "PATH", knowledge.Path("does-not-exist.json"))

    osm_rows = {
        "railway_station": [{"name": "Lucknow Charbagh", "lat": 26.832, "lon": 80.922, "type": "station",
                             "type_label": "Station", "osm_url": "osm/node/1"}],
        "attraction": [
            {"name": "Bara Imambara", "lat": 26.869, "lon": 80.913, "type": "monument", "type_label": "Monument", "osm_url": "osm/way/2"},
            {"name": "Rumi Darwaza", "lat": 26.868, "lon": 80.912, "type": "monument", "type_label": "Monument", "osm_url": "osm/way/3"},
            {"name": "Ambedkar Park", "lat": 26.851, "lon": 80.979, "type": "attraction", "type_label": "Attraction", "osm_url": "osm/way/4"},
        ],
    }

    async def fake_find_places(kind, lat, lon, radius_m=3000, limit=12):
        return osm_rows.get(kind, [])[:limit]

    async def fake_geocode(q):
        return Place(name="Lucknow", lat=26.85, lon=80.95, state="Uttar Pradesh", country="India")

    async def no_wiki(*a, **k):
        return []

    monkeypatch.setattr(explore_tools.osm, "find_places", fake_find_places)
    monkeypatch.setattr(explore_tools.wikiplaces, "famous_near", no_wiki)
    monkeypatch.setattr(explore_tools, "geocode", fake_geocode)
    return explore_tools


def test_city_explorer_falls_back_to_osm_without_graph(empty_graph_with_osm):
    import asyncio

    res = asyncio.run(empty_graph_with_osm.city_explorer("Lucknow", start="Lucknow station", max_stops=3))
    assert res.data["start"]["kind"] == "station"
    assert res.data["start"]["name"] == "Lucknow Charbagh"
    assert {s["name"] for s in res.data["route"]} == {"Bara Imambara", "Rumi Darwaza", "Ambedkar Park"}
    assert res.data["metro"] is True
    assert "OpenStreetMap" in res.attribution[0]


def test_discover_uses_wikipedia_for_a_city_without_graph(empty_graph_with_osm, monkeypatch):
    """'Lucknow ki heritage' with no graph: famous places from Wikipedia, not an empty card."""
    import asyncio

    from services.providers import wikiplaces

    pages = [
        {"name": "Bara Imambara", "description": "Shia shrine and monument in Lucknow", "lat": 26.869, "lon": 80.913,
         "views": 9000, "image": "https://upload.wikimedia.org/x.jpg", "wiki": "https://en.wikipedia.org/wiki/Bara_Imambara"},
        {"name": "Rumi Darwaza", "description": "gate in Lucknow, India", "lat": 26.868, "lon": 80.912, "views": 7000,
         "image": None, "wiki": "https://en.wikipedia.org/wiki/Rumi_Darwaza"},
        {"name": "La Martiniere College", "description": "school in Lucknow", "lat": 26.84, "lon": 80.96, "views": 8000,
         "image": None, "wiki": "w"},
        {"name": "Hazratganj", "description": "neighbourhood in Lucknow", "lat": 26.85, "lon": 80.94, "views": 9500,
         "image": None, "wiki": "w"},
    ]

    async def fake_around(lat, lon, radius_m):
        return pages

    monkeypatch.setattr(wikiplaces, "_around", fake_around)
    monkeypatch.setattr(wikiplaces, "famous_near", REAL_FAMOUS_NEAR)  # undo the fixture's stub
    res = asyncio.run(empty_graph_with_osm.discover_places("heritage", state="Lucknow"))
    names = [p["name"] for p in res.data["places"]]
    assert names[:2] == ["Bara Imambara", "Rumi Darwaza"]
    assert "La Martiniere College" not in names and "Hazratganj" not in names
    assert res.data["places"][0]["image"]


def test_flat_panoramas_never_wrap_full_circle():
    haov, vaov = panorama.view_angles(7000, 1000)
    assert haov <= 300
    haov, _ = panorama.view_angles(2400, 1000)
    assert 100 <= haov <= 130
