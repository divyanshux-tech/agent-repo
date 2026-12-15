"""Offline tests for safety reviews and Safarnama diaries (Supabase and the LLM switched off)."""
import asyncio

import pytest

from services import diary_service as diary
from services import gems_service as gems
from services import safety_service as safety
from services.tools import registry

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64


@pytest.fixture(autouse=True)
def offline(tmp_path, monkeypatch):
    for mod in (safety, gems, diary):
        monkeypatch.setattr(mod, "_db", lambda: None)
    monkeypatch.setattr(safety, "LOCAL_PATH", tmp_path / "safety_reviews.json")
    monkeypatch.setattr(gems, "LOCAL_PATH", tmp_path / "community_gems.json")
    monkeypatch.setattr(diary, "LOCAL_PATH", tmp_path / "travel_diaries.json")
    monkeypatch.setattr(diary, "UPLOAD_DIR", tmp_path / "diary_uploads")
    safety._cache["t"] = 0.0
    gems._cache["t"] = 0.0
    safety._recent.clear()
    diary._recent.clear()


def run(coro):
    return asyncio.run(coro)


def review(**over):
    body = {"place": "Pushkar", "state": "Rajasthan", "rating": 4, "women_safety": 3, "scams": "minor",
            "after_dark": "careful", "tips": "Touts at the ghats ask for puja money; say no politely."}
    body.update(over)
    return safety.ReviewIn.model_validate(body)


def test_no_score_until_enough_reviews():
    run(safety.submit(review(), owner="a", ip="1"))
    s = run(safety.summary(place="Pushkar"))
    assert s["count"] == 1 and s["enough"] is False and s["overall"] is None
    run(safety.submit(review(rating=2, women_safety=None, scams="none"), owner="b", ip="2"))
    s = run(safety.summary(place="pushkar"))
    assert s["enough"] and s["overall"] == 3.0 and s["women"] == 3.0
    assert s["scams_reported"] == 1 and s["after_dark_careful"] == 2
    assert "owner" not in s["reviews"][0]


def test_review_validation_and_rate_limit():
    with pytest.raises(Exception):
        review(tips="too short")
    with pytest.raises(Exception):
        review(scams="maybe")
    for _ in range(10):
        run(safety.submit(review(), owner="x", ip="9"))
    with pytest.raises(safety.SafetyError):
        run(safety.submit(review(), owner="x", ip="9"))


def test_agent_safety_tools():
    tool = registry.get("share_safety_review")
    out = run(tool.fn(place="Hampi", rating=5, tips="Rent a cycle, sunset at Hemakuta hill is safe and busy."))
    assert out.data["saved"]
    run(safety.submit(review(place="Hampi", state="Karnataka", rating=4), owner="z", ip="3"))
    res = run(registry.get("community_safety").fn(place="Hampi"))
    assert res.data["enough"] and "4.5 out of 5" in res.speak


def test_compose_without_llm_uses_the_travellers_words(monkeypatch):
    import services.llm_provider as llm

    class NoLLM:
        async def generate_json(self, *_a, **_k):
            return None
    monkeypatch.setattr(llm, "get_llm_provider", lambda: NoLLM())
    out = run(diary.compose(["Amer Fort, Jaipur", "Hawa Mahal, Jaipur", "Sam dunes, Jaisalmer"], travellers="Aarav & Meera"))
    assert out["ai"] is False and len(out["captions"]) == 3 and "Amer Fort" in out["story"]


def test_publish_and_fetch_diary():
    d = diary.DiaryIn.model_validate({"title": "Royal echoes", "style": "film", "ratio": "4:5", "track": "own",
                                       "shots": [{"caption": "Gate at dawn", "place": "Amer"}]})
    saved = run(diary.publish(d, [JPEG] * 4, owner="me", ip="1"))
    assert len(saved["id"]) == 10 and saved["track"] == "raga" and "owner" not in saved
    assert saved["shots"][0]["caption"] == "Gate at dawn" and saved["shots"][3]["caption"] == ""
    path = saved["shots"][0]["url"].split("/api/v2/diary/photo/")[1]
    assert diary.local_photo(path) is not None
    assert diary.local_photo("../secrets.env") is None
    assert run(diary.get(saved["id"]))["title"] == "Royal echoes"
    assert [x["id"] for x in run(diary.mine("me"))] == [saved["id"]]
    assert run(diary.get("nope")) is None


def test_publish_rejects_bad_photos():
    d = diary.DiaryIn.model_validate({"title": "Trip"})
    with pytest.raises(diary.DiaryError):
        run(diary.publish(d, [JPEG] * 3, owner="me", ip="1"))
    with pytest.raises(diary.DiaryError):
        run(diary.publish(d, [JPEG] * 3 + [b"GIF89a"], owner="me", ip="1"))
