"""Offline tests for the IRCTC client and rail tools (the API calls are stubbed)."""
import asyncio

import pytest

from services import irctc
from services.tools import registry


def test_pick_accepts_any_spelling():
    row = {"TrainName": "Rajdhani", "current_station_name": "Kota"}
    assert irctc.pick(row, "train_name") == "Rajdhani"
    assert irctc.pick(row, "currentStationName") == "Kota"
    assert irctc.pick(row, "missing", default=1) == 1


def test_train_and_pnr_numbers_are_validated():
    assert irctc.train_no("Train 12951") == "12951"
    with pytest.raises(irctc.RailError):
        irctc.train_no("1295")
    res = asyncio.run(registry.run("pnr_status", {"pnr": "12345"}))
    assert res.data["error"] == "provider_unavailable" and "10 digits" in res.speak


def test_station_code_passes_codes_through():
    assert asyncio.run(irctc.station_code("NDLS"))[0] == "NDLS"


def _stub(monkeypatch, data):
    calls = []

    async def fake_get(kind, attempts, cache_key):
        calls.append((kind, list(attempts)))
        return data

    monkeypatch.setattr(irctc, "_get", fake_get)
    return calls


def test_pnr_status_card(monkeypatch):
    _stub(monkeypatch, {"Pnr": "1234567890", "TrainNo": "12951", "TrainName": "Mumbai Rajdhani", "Doj": "20-12-2026",
                        "ChartPrepared": False, "PassengerStatus": [
                            {"Number": 1, "BookingStatus": "WL 12", "CurrentStatus": "RAC 3"},
                            {"Number": 2, "BookingStatus": "CNF", "CurrentStatus": "CNF", "Coach": "B2", "Berth": 41}]})
    res = asyncio.run(registry.run("pnr_status", {"pnr": "1234567890"}))
    assert res.ui_event == "SHOW_PNR"
    assert [p["now"] for p in res.data["passengers"]] == ["RAC 3", "CNF"]
    assert "1234567890" not in res.speak  # never read the PNR aloud
    assert "isn't prepared" in res.speak


def test_live_status_card(monkeypatch):
    _stub(monkeypatch, {"train_name": "Rajdhani", "current_station_name": "Kota Jn", "delay": 25,
                        "upcoming_stations": [{"station_name": "Sawai Madhopur", "station_code": "SWM", "eta": "21:10"}]})
    res = asyncio.run(registry.run("train_live_status", {"train": "12951"}))
    assert res.data["delay_min"] == 25 and res.data["next"][0]["code"] == "SWM"
    assert "25 minutes late" in res.speak


def test_schedule_tries_v2_then_v1(monkeypatch):
    calls = _stub(monkeypatch, {"route": [{"station_name": "Mumbai Central", "station_code": "MMCT", "std": "17:00"},
                                          {"station_name": "New Delhi", "station_code": "NDLS", "sta": "08:32"}]})
    res = asyncio.run(registry.run("train_schedule", {"train": "12951"}))
    assert [p for p, _ in calls[0][1]] == ["/api/v1/getTrainScheduleV2", "/api/v1/getTrainSchedule"]
    assert len(res.data["stops"]) == 2 and "Mumbai Central" in res.speak
