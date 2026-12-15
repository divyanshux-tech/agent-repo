"""The Local insights map and the 360 page read curated points and tours over HTTP."""
from fastapi.testclient import TestClient

import main

client = TestClient(main.app)


def test_map_points_have_every_layer_with_coordinates():
    points = client.get("/api/v2/guide/map-points").json()["points"]
    layers = {p["layer"] for p in points}
    assert {"tours", "places"} <= layers
    for p in points:
        assert -90 <= p["lat"] <= 90 and -180 <= p["lon"] <= 180
        assert p["name"] and p["link"].startswith("/")


def test_tours_list_and_one_tour():
    tours = client.get("/api/v2/guide/tours").json()["tours"]
    assert len(tours) >= 30
    scene = client.get(f"/api/v2/guide/tours/{tours[0]['id']}").json()["scene"]
    assert scene["vantages"] and all(v["kind"] == "360" for v in scene["vantages"])
    assert client.get("/api/v2/guide/tours/not-a-tour").status_code == 404
