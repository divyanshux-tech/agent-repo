"""Offline tests for hidden gems: the starter list, lookups, validation, and a submission saved to the local
fallback store (Supabase switched off), then seen by the agent tools."""
import asyncio

import pytest

from services import gems_service as gems
from services.tools import registry

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64


@pytest.fixture(autouse=True)
def offline(tmp_path, monkeypatch):
    monkeypatch.setattr(gems, "_db", lambda: None)
    monkeypatch.setattr(gems, "LOCAL_PATH", tmp_path / "community_gems.json")
    monkeypatch.setattr(gems, "UPLOAD_DIR", tmp_path / "uploads")
    gems._cache["t"] = 0.0
    gems._recent.clear()


def run(coro):
    return asyncio.run(coro)


def valid(**over):
    body = {
        "name": "Test Falls", "state": "Meghalaya", "nearest_town": "Sohra", "lat": 25.27, "lon": 91.73,
        "category": "waterfall", "tagline": "A quiet plunge pool",
        "description": "A small waterfall in a forest gorge with a clear pool, reached by a short village trail.",
        "things_to_do": [{"title": "Swim in the pool", "note": "Only in winter"}],
        "local_insights": ["Ask at the village shop for a guide", "  "],
        "review": {"rating": 5, "text": "Beautiful and almost empty on a weekday."},
        "safety": {"rating": 4, "standards": {"network": "none", "medical_km": 12}},
        "best_months": [11, 12, 13, 0, 1],
        "submitted_by": "Riya",
    }
    body.update(over)
    return gems.GemIn.model_validate(body)


def test_starter_gems_are_complete_and_in_india():
    seed = [g for g in gems._load_seed() if g.get("submitted_by") == "Safar team"]  # hand-written ones
    assert len(seed) >= 12
    slugs = [g["slug"] for g in seed]
    assert len(slugs) == len(set(slugs))
    for g in seed:
        assert 6 <= g["lat"] <= 37.5 and 68 <= g["lon"] <= 97.5, g["slug"]
        assert g["category"] in gems.CATEGORIES, g["slug"]
        assert g["things_to_do"] and g["local_insights"] and g["description"], g["slug"]
        assert 1 <= g["safety"]["rating"] <= 5 and g["safety"]["standards"], g["slug"]
        # each starter gem must also pass the same validation a traveller's submission does
        gems.GemIn.model_validate({k: v for k, v in g.items() if k in gems.GemIn.model_fields})


def test_find_by_name_and_near():
    assert run(gems.find("gandikota"))["slug"] == "gandikota"
    assert run(gems.find("Ziro"))["slug"] == "ziro-valley"
    assert run(gems.find("somewhere that does not exist")) is None
    near = run(gems.near(15.49, 73.83, radius_km=50))  # Panaji
    divar = next(g for g in near if g["slug"] == "divar-island")
    assert divar["distance_km"] < 20 and near == sorted(near, key=lambda g: g["distance_km"])


def test_validation_cleans_input():
    g = valid()
    assert g.best_months == [1, 11, 12]
    assert g.local_insights == ["Ask at the village shop for a guide"]
    with pytest.raises(ValueError):
        valid(lat=51.5, lon=-0.12)  # London
    with pytest.raises(ValueError):
        valid(safety={"rating": 3, "standards": {"network": "excellent"}})
    with pytest.raises(ValueError):
        valid(description="too short")


def test_submit_saves_photos_and_agents_see_it():
    saved = run(gems.submit(valid(), [JPEG, JPEG, JPEG], owner="guest:test", ip="1.2.3.4"))
    assert saved["source"] == "community" and saved["submitted_by"] == "Riya"
    assert len(saved["photos"]) == 3 and saved["photos"][0]["url"].startswith("/api/v2/gems/photo/")
    assert "owner" not in saved
    path = saved["photos"][0]["url"].split("/photo/", 1)[1]
    assert gems.local_photo(path) is not None
    assert gems.local_photo("../../etc/passwd") is None

    listed = run(gems.list_gems(state="meghalaya"))
    assert listed[0]["slug"] == saved["slug"]

    res = run(registry.run("hidden_gem_details", {"place": "Test Falls"}))
    assert res.ui_event == "SHOW_GEM" and res.data["gem"]["slug"] == saved["slug"]
    assert "Riya" in res.speak and "Safety 4/5" in res.speak and "no mobile network" in res.speak

    browse = run(registry.run("browse_hidden_gems", {"state": "Meghalaya"}))
    assert browse.ui_event == "SHOW_PLACES"
    assert {g["slug"] for g in browse.data["gems"]} >= {saved["slug"], "shnongpdeng"}


def test_submit_rejects_bad_photos():
    with pytest.raises(gems.GemError):
        run(gems.submit(valid(), [JPEG, JPEG], owner="o", ip="ip"))           # too few
    with pytest.raises(gems.GemError):
        run(gems.submit(valid(), [JPEG, JPEG, b"<svg/>"], owner="o", ip="ip"))  # not an image


def test_reports_hide_a_gem():
    saved = run(gems.submit(valid(name="Report Me Point"), [JPEG] * 3, owner="o", ip="9.9.9.9"))
    for _ in range(5):
        run(gems.bump(saved["slug"], "report_count"))
    assert run(gems.get_gem(saved["slug"])) is None


def test_unknown_gem_invites_sharing():
    res = run(registry.run("hidden_gem_details", {"place": "Nowhere Lake"}))
    assert res.data["found"] is False and "share" in res.speak.lower()
