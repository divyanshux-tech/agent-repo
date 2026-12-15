"""View selection: any place gets its own landmarks, states get destinations (not random files), every
viewpoint says what it shows. Offline: Wikipedia, Commons and Mapillary are stubbed."""
import asyncio

import pytest

from services.providers import panorama, tours, wikiplaces


def mark(name, desc, lat, lon, views=100, w=2048, h=1365, extract=""):
    slug = name.replace(" ", "_")
    return {"name": name, "description": desc, "extract": extract, "lat": lat, "lon": lon, "views": views,
            "image": f"https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/{slug}.jpg/2048px-{slug}.jpg",
            "image_w": w, "image_h": h, "image_file": f"{slug}.jpg", "index": 0,
            "wiki": f"https://en.wikipedia.org/wiki/{slug}"}


ROHTASGARH = mark("Rohtasgarh", "Fort in Bihar, India", 24.62, 83.92, extract="Rohtasgarh is a hill fort.")
TOMB = mark("Sher Shah Suri Tomb", "Mausoleum in Sasaram, Bihar", 24.95, 84.02, views=900)
SASARAM = mark("Sasaram", "City in Bihar, India", 24.95, 84.03)
DISTRICT = mark("Rohtas district", "District of Bihar, India", 24.9, 84.0)
FAR = mark("Rohtas Fort", "Fort in Punjab, Pakistan", 32.97, 73.58)  # never in India, but test the 40 km rule


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    calls = {"commons": 0}

    async def search(query, limit=20):
        q = query.lower()
        if "kerala" in q:
            return [mark("Munnar", "Hill station in Kerala, India", 10.09, 77.06, views=5000),
                    mark("Folk dance of Kerala", "Dance form of Kerala", 10.5, 76.2, views=9000),
                    mark("Alappuzha", "City in Kerala", 9.49, 76.33, views=3000,
                         extract="Alappuzha is known for its backwaters and houseboats in Kerala."),
                    mark("Government Polytechnic", "College in Kerala", 10.7, 76.3)]
        if "rohtas" in q or "sasaram" in q:
            return [DISTRICT, ROHTASGARH, SASARAM, TOMB]
        return []

    async def near(lat, lon, radius_km=10, limit=12):
        return [TOMB] if abs(lat - 24.95) < 0.5 else []

    async def commons(place, lat=None, lon=None):
        calls["commons"] += 1
        return {"360": [], "panorama": [], "photo": []}

    monkeypatch.setattr(wikiplaces, "search_landmarks", search)
    monkeypatch.setattr(wikiplaces, "landmarks_near", near)
    monkeypatch.setattr(panorama, "commons_views", commons)
    monkeypatch.setattr(panorama, "_VERIFIED", [])
    monkeypatch.setattr(tours, "_tours", [])
    monkeypatch.delenv("MAPILLARY_TOKEN", raising=False)
    return calls


def test_a_place_the_geocoder_missed_still_gets_its_landmarks():
    scene = asyncio.run(panorama.find_view("Rohtas Sasaram"))
    labels = [v["label"] for v in scene["vantages"]]
    assert labels[:2] == ["Rohtasgarh", "Sasaram"]            # named in the request, first
    assert "Sher Shah Suri Tomb" in labels                     # famous nearby
    assert "Rohtas district" not in labels                     # a district page is not a sight
    assert scene["lat"] == ROHTASGARH["lat"]                   # placed from the page that names it
    fort = scene["vantages"][0]
    assert fort["kind"] == "photo" and fort["subject"] == "Rohtasgarh"
    assert "hill fort" in fort["about"] and fort["about"].startswith("Fort in Bihar")
    assert fort["preview_url"].endswith("480px-Rohtasgarh.jpg")
    assert fort["vision_url"].endswith("1024px-Rohtasgarh.jpg")


def test_a_state_gets_destinations_not_random_files(offline):
    scene = asyncio.run(panorama.find_view("Kerala"))
    labels = [v["label"] for v in scene["vantages"]]
    assert labels == ["Munnar", "Alappuzha"]                   # dance forms and colleges are out
    assert offline["commons"] == 0                             # no "Kerala 360" text search at all
    assert scene["state"] == "Kerala"


def test_a_namesake_far_away_is_corrected_by_the_named_page(monkeypatch):
    async def search(query, limit=20):
        return [ROHTASGARH]

    monkeypatch.setattr(wikiplaces, "search_landmarks", search)
    # geocoder put "Rohtas fort" somewhere else entirely
    scene = asyncio.run(panorama.find_view("Rohtas fort", 32.97, 73.58))
    assert scene["vantages"][0]["label"] == "Rohtasgarh" and scene["lat"] == ROHTASGARH["lat"]


def test_nothing_real_means_none(monkeypatch):
    scene = asyncio.run(panorama.find_view("Nowhere-in-particular"))
    assert scene is None


def test_landmark_parse_drops_maps_and_tiny_images():
    page = {"title": "Rohtasgarh", "description": "Fort", "coordinates": [{"lat": 24.6, "lon": 83.9}],
            "thumbnail": {"source": "https://upload.wikimedia.org/x/2048px-a.jpg", "width": 2048, "height": 1300},
            "pageimage": "Rohtasgarh_fort.jpg", "pageviews": {"a": 5, "b": None}}
    assert wikiplaces._landmark(page)["views"] == 5
    assert wikiplaces._landmark({**page, "pageimage": "Rohtas_district_map.svg"}) is None
    assert wikiplaces._landmark({**page, "thumbnail": {"source": "u", "width": 300, "height": 200}}) is None
    assert wikiplaces._landmark({**page, "coordinates": [{"lat": 51.5, "lon": -0.1}]}) is None   # not India


def test_thumb_resize_and_kinds():
    url = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/2048px-X.jpg"
    assert panorama._thumb_at(url, 480).endswith("/480px-X.jpg")
    assert panorama._thumb_at("https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg", 480).endswith("/a/ab/X.jpg")
    wide = panorama.landmark_vantage(mark("Ghats", "Ghat", 25.3, 83.0, w=6000, h=1500))
    assert wide["kind"] == "panorama" and wide["haov"] <= 300


def test_off_topic_commons_files_are_dropped():
    for name in ("Folk Dance of Kerala", "IPT and GPTC Shoranur", "Kerala – India (Unsplash)"):
        assert not panorama._belongs({"name": name, "lat": None}, "Kerala", None, None)
