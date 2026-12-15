"""Offline tests for the shared tool layer (no network)."""
import pytest

from services.providers import panorama, routing, wikivoyage
from services.providers.base import ToolResult
from services.tools import registry
from services.tools.guide_tools import compare_stays, split_budget_plan
from services.tools.travel_tools import booking_links


def test_every_tool_has_a_valid_gemini_declaration():
    decls = registry.declarations()
    assert len(decls) >= 15
    for d in decls:
        assert d["name"] and d["description"]
        if "parameters" not in d:  # tools without arguments send no schema (Gemini rejects an empty OBJECT)
            continue
        assert d["parameters"]["type"] == "OBJECT"
        for spec in d["parameters"]["properties"].values():
            assert spec["type"] in {"STRING", "INTEGER", "NUMBER", "BOOLEAN"}


@pytest.mark.asyncio
async def test_unknown_tool_returns_error_not_exception():
    result = await registry.run("teleport", {})
    assert isinstance(result, ToolResult)
    assert result.data["error"] == "unknown_tool"


@pytest.mark.asyncio
async def test_missing_required_argument_is_reported():
    result = await registry.run("get_weather", {})
    assert result.data["error"] == "bad_arguments"


@pytest.mark.asyncio
async def test_split_budget_tool_coerces_string_numbers():
    result = await registry.run("split_budget", {"total_inr": "30000", "travellers": "2", "days": "5"})
    assert result.data["per_person_per_day_inr"] == 3000
    assert sum(c["share"] for c in result.data["categories"]) == pytest.approx(1.0)


def test_split_budget_plan_backpacker_spends_less_on_stay():
    cheap = split_budget_plan(20000, 2, 4, "backpacker")
    lux = split_budget_plan(20000, 2, 4, "luxury")
    stay = lambda p: next(c for c in p["categories"] if c["category"] == "stay")["total_inr"]  # noqa: E731
    assert stay(cheap) < stay(lux)


def test_compare_stays_solo_prefers_hostel_and_group_gets_whole_unit_option():
    solo = compare_stays(1, 2)
    assert solo[0]["type"] == "hostel" and solo[0]["best_value"]
    assert all(r["type"] != "apartment" for r in solo)
    group = compare_stays(5, 2)
    assert any(r["type"] == "apartment" for r in group)
    assert all(r["estimate"] for r in group)


def test_mode_estimates_flags_one_cheapest_and_one_fastest():
    modes = routing.mode_estimates(1200, drive_min=1300)
    assert sum(m["cheapest"] for m in modes) == 1
    assert sum(m["fastest"] for m in modes) == 1
    assert any(m["mode"].startswith("flight") for m in modes)
    assert not any(m["mode"].startswith("cab") for m in modes)


def test_equirectangular_check_rejects_flat_photos():
    assert panorama.is_equirectangular(8000, 4000, "Hampi 360 panorama")
    assert not panorama.is_equirectangular(8000, 4000, "Hampi temple wide shot")
    assert not panorama.is_equirectangular(6000, 4000, "360 view")
    assert not panorama.is_equirectangular(2000, 1000, "360 view")


def test_wikivoyage_listing_and_climate_parsing():
    text = "{{see | name=[[Amber Fort]] | lat=26.98 | long=75.85 | content=Hilltop '''fort'''. }}"
    items = wikivoyage.parse_listings(text, "see")
    assert items[0]["name"] == "Amber Fort"
    assert items[0]["lat"] == pytest.approx(26.98)
    assert "fort" in items[0]["description"] and "'''" not in items[0]["description"]

    nums = []
    for lo, hi, rain in [(8, 22, 5), (11, 25, 8), (16, 31, 5), (22, 37, 4), (26, 41, 10), (28, 40, 60),
                         (26, 34, 200), (25, 32, 180), (24, 33, 60), (19, 33, 15), (13, 28, 3), (9, 24, 3)]:
        nums += [lo, hi, rain]
    tpl = "{{climate chart|Jaipur|" + "|".join(str(n) for n in nums) + "}}"
    climate = wikivoyage.parse_climate(tpl)
    assert "Nov" in climate["best_months"] and "May" not in climate["best_months"]
    assert "Jul" in climate["wet_months"] and "May" in climate["hot_months"]


def test_booking_links_are_prefilled_official_sites():
    stay = booking_links("stay", "", "Jaipur", "2026-12-20", travellers=3, nights=2)
    assert "booking.com" in stay[0]["url"] and "checkout=2026-12-22" in stay[0]["url"]
    assert booking_links("train", "Delhi", "Jaipur", None)[0]["site"] == "IRCTC"
