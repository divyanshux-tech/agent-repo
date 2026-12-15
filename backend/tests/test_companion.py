"""Street walk, look-around, the itinerary plan and the guide's 'eyes' (no network)."""
import asyncio

import pytest

from services.agent import live_gateway
from services.tools import companion_tools, registry, travel_tools


def test_relative_direction_uses_heading_when_known():
    assert companion_tools._relative(90, 90) == "ahead"
    assert companion_tools._relative(180, 90) == "on your right"
    assert companion_tools._relative(0, 90) == "on your left"
    assert companion_tools._relative(270, 90) == "behind you"
    assert companion_tools._relative(90, None) == "east"


def test_surroundings_sorts_by_distance_and_dedupes(monkeypatch):
    places = {
        "attraction": [{"name": "Ghat", "lat": 25.3110, "lon": 83.0100, "type_label": "ghat"}],
        "temple": [{"name": "Ghat", "lat": 25.3110, "lon": 83.0100},
                   {"name": "Small temple", "lat": 25.3101, "lon": 83.0100}],
        "food": [{"name": "Lassi shop", "lat": 25.3100, "lon": 83.0105}],
        "viewpoint": [],
    }

    async def fake(kind, lat, lon, radius_m=500, limit=8):
        return places[kind]

    monkeypatch.setattr(companion_tools.osm, "find_places", fake)
    out = asyncio.run(companion_tools.surroundings(25.3100, 83.0100, heading=0))
    names = [p["name"] for p in out["around"]]
    assert names.count("Ghat") == 1
    assert out["around"] == sorted(out["around"], key=lambda p: p["metres"])
    assert next(p for p in out["around"] if p["name"] == "Ghat")["direction"] == "ahead"
    assert out["facing_known"] is True


def test_tools_without_params_declare_no_schema():
    decl = {d["name"]: d for d in registry.declarations()}
    assert "parameters" not in decl["look_around"]
    assert "parameters" in decl["street_view"]


@pytest.mark.parametrize("url,ok", [
    ("https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1280px-X.jpg", True),
    ("https://scontent-sin6-1.xx.fbcdn.net/m1/v/t6/abc.jpg", True),
    ("http://upload.wikimedia.org/x.jpg", False),          # not https
    ("https://evil.com/upload.wikimedia.org.jpg", False),
    ("https://fbcdn.net.evil.com/x.jpg", False),
    ("https://127.0.0.1/x.jpg", False),
    ("https://localhost/x.jpg", False),
])
def test_view_images_only_from_allowlisted_hosts(url, ok):
    assert live_gateway._allowed_image(url) is ok


def test_commons_files_must_belong_to_the_place():
    from services.providers import panorama
    kolkata = {"name": "Central Hall - Currency Building - Kolkata", "lat": 22.57, "lng": 88.35}
    assert not panorama._belongs(kolkata, "Agra", 27.18, 78.01)                     # geotagged 1,200 km away
    assert panorama._belongs({"name": "Agra Fort courtyard", "lat": None}, "Agra", 27.18, 78.01)
    assert not panorama._belongs({"name": "Currency Building", "lat": None}, "Agra", 27.18, 78.01)
    label = panorama.clean_label("Central Hall - Ground Floor - Currency Building - 360x180 Degree "
                                 "Equirectangular View - Dalhousie Square - Kolkata 2016-06-02 4184-4194")
    assert "360x180" not in label and "4184" not in label and "Equirectangular" not in label
    assert label.startswith("Central Hall")


def test_trip_dates_default_to_a_week_out_and_respect_given_date():
    assert travel_tools._trip_dates("2027-01-10", 3) == ["2027-01-10", "2027-01-11", "2027-01-12"]
    assert len(travel_tools._trip_dates("not a date", 2)) == 2


def test_plan_itinerary_adds_trip_summary_and_budget(monkeypatch):
    async def fake_generate(**kw):
        return {"destination": kw["destination"], "days": [{"day": i + 1, "title": f"D{i + 1}", "slots": []}
                                                           for i in range(kw["days"])]}

    import services.itinerary_service as svc
    monkeypatch.setattr(svc, "generate_itinerary", fake_generate)
    res = asyncio.run(travel_tools.plan_itinerary("Varanasi", days=5, budget_inr=20000, travellers=3,
                                                  group_type="solo", start_date="2027-02-01"))
    trip = res.data["trip"]
    assert trip["travellers"] == 1  # solo means one person whatever was said
    assert trip["start_date"] == "2027-02-01" and trip["end_date"] == "2027-02-05"
    assert res.data["days"][4]["date"] == "2027-02-05"
    assert res.data["budget"]["total_inr"] == 20000
    assert res.ui_event == "SHOW_ITINERARY"
