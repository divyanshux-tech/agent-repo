"""The LLM response cache: exact repeats are served without a second model call; failures are never stored."""
import asyncio

import pytest

from services import llm_cache
from services.llm_provider import LLMProvider


@pytest.fixture(autouse=True)
def tmp_cache(tmp_path, monkeypatch):
    monkeypatch.setattr(llm_cache, "PATH", tmp_path / "llm_cache.json")
    llm_cache._mem.clear()
    monkeypatch.setattr(llm_cache, "_loaded", True)


def test_expiry_and_no_failures():
    k = llm_cache.key("x", {"a": 1})
    assert k == llm_cache.key("x", {"a": 1}) and k != llm_cache.key("x", {"a": 2})
    llm_cache.put(k, None, 60)
    assert llm_cache.get(k) is None
    llm_cache.put(k, {"ok": True}, 60)
    assert llm_cache.get(k) == {"ok": True}
    llm_cache.put(k, {"ok": True}, -1)
    assert llm_cache.get(k) is None


def test_provider_calls_model_once_for_identical_requests(monkeypatch):
    calls = []

    async def fake(self, system_prompt, payload):
        calls.append(payload)
        return {"answer": len(calls)}

    monkeypatch.setattr(LLMProvider, "_generate_json", fake)
    p = LLMProvider()
    a = asyncio.run(p.generate_json("sys", {"q": "Goa"}))
    b = asyncio.run(p.generate_json("sys", {"q": "Goa"}))
    c = asyncio.run(p.generate_json("sys", {"q": "Hampi"}))
    assert a == b == {"answer": 1} and c == {"answer": 2} and len(calls) == 2
