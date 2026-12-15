"""Curated tours, viewpoint payloads for the model, and the browser round trip for moving the view."""
import asyncio
import json

import pytest

from services.agent.chat_agent import compact
from services.agent.live_gateway import BrowserLink
from services.providers import tours

TOURS = [
    {"id": "taj-mahal", "name": "Taj Mahal", "region": "Uttar Pradesh, India", "lat": 27.175, "lon": 78.0421,
     "aliases": [], "vantages": [
         {"label": "On the great plinth", "url": "https://upload.wikimedia.org/wikipedia/commons/f/fb/Taj_360.jpg", "credit": "A — CC BY-SA 4.0"},
         {"label": "The charbagh, looking back at the great gate", "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bf/Garden.jpg/3840px-Garden.jpg", "credit": "B — CC BY-SA 4.0"},
     ], "story": {"tagline": "Grief in marble.", "intro": "Tomb of Mumtaz Mahal.", "history": "Begun 1632.",
                  "visiting": {"best_time": "Oct–Mar"}, "see_this": [{"title": "Pietra dura", "detail": "Inlaid stone."}]}},
    {"id": "qutub", "name": "Qutub Minar, Delhi", "region": "Delhi, India", "lat": 28.5245, "lon": 77.1855,
     "aliases": ["Qutub Minar"], "vantages": [{"label": "At the base", "url": "https://example.org/q.jpg", "credit": "C"}]},
]


@pytest.fixture(autouse=True)
def tour_data(monkeypatch):
    monkeypatch.setattr(tours, "_tours", TOURS)


def test_find_tour_by_name_region_and_proximity():
    assert tours.find_tour("Taj Mahal Agra")["id"] == "taj-mahal"
    assert tours.find_tour("qutub minar")["id"] == "qutub"
    assert tours.find_tour("Delhi")["id"] == "qutub"
    assert tours.find_tour("somewhere", 27.17, 78.04)["id"] == "taj-mahal"   # within 2 km
    assert tours.find_tour("Kalpa", 31.53, 78.25) is None


def test_scene_has_every_viewpoint_with_its_credit():
    scene = tours.scene_from_tour(TOURS[0])
    assert [v["label"] for v in scene["vantages"]] == ["On the great plinth", "The charbagh, looking back at the great gate"]
    assert scene["panorama_url"] == TOURS[0]["vantages"][0]["url"]
    assert scene["attribution"] == "A — CC BY-SA 4.0"
    assert scene["kind"] == "360" and scene["story"]["tagline"] == "Grief in marble."


def test_commons_thumb_for_originals_and_thumbs():
    assert tours.commons_thumb("https://upload.wikimedia.org/wikipedia/commons/f/fb/Taj_360.jpg") == \
        "https://upload.wikimedia.org/wikipedia/commons/thumb/f/fb/Taj_360.jpg/960px-Taj_360.jpg"
    assert tours.commons_thumb("https://upload.wikimedia.org/wikipedia/commons/thumb/b/bf/Garden.jpg/3840px-Garden.jpg") == \
        "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bf/Garden.jpg/960px-Garden.jpg"


def test_model_payload_has_view_names_not_image_urls():
    scene = tours.scene_from_tour(TOURS[0])
    out = compact({"scene": scene, "views": [v["label"] for v in scene["vantages"]], "showing": scene["name"]})
    text = json.dumps(out)
    assert "upload.wikimedia.org" not in text
    assert out["views"][1].startswith("The charbagh")


def test_browser_link_round_trip_and_timeout(monkeypatch):
    sent = []

    class FakeWS:
        async def send_text(self, text):
            sent.append(json.loads(text))

    async def scenario():
        link = BrowserLink(FakeWS())
        task = asyncio.create_task(link.ask("switch_view", {"view": "next"}))
        await asyncio.sleep(0)
        assert sent[-1]["type"] == "view_command" and sent[-1]["args"] == {"view": "next"}
        link.answer(sent[-1]["id"], {"switched": True, "now": "The charbagh"})
        assert (await task)["now"] == "The charbagh"

        monkeypatch.setattr("services.agent.live_gateway.BROWSER_TIMEOUT_S", 0.05)
        assert "unavailable" in await link.ask("control_view", {"action": "left"})

    asyncio.run(scenario())
