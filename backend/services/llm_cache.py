"""
A small response cache so identical LLM requests don't spend free-tier quota twice.

Only exact repeats are served from here (same prompt, same inputs), so answer quality is unchanged: the model would
have been asked the very same thing. Entries live in memory and in data/llm_cache.json (gitignored) so a restart
keeps them; each kind of request picks its own time-to-live.
"""
from __future__ import annotations

import hashlib
import json
import logging
import threading
import time
from collections import OrderedDict
from pathlib import Path
from typing import Any, Optional

logger = logging.getLogger(__name__)

PATH = Path(__file__).resolve().parents[1] / "data" / "llm_cache.json"
MAX_ENTRIES = 600
_lock = threading.Lock()
_mem: "OrderedDict[str, tuple[float, Any]]" = OrderedDict()
_loaded = False
stats = {"hits": 0, "misses": 0}


def key(*parts: Any) -> str:
    raw = json.dumps(parts, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def _load() -> None:
    global _loaded
    if _loaded:
        return
    _loaded = True
    try:
        rows = json.loads(PATH.read_text(encoding="utf-8"))
        now = time.time()
        for k, (exp, val) in rows.items():
            if exp > now:
                _mem[k] = (exp, val)
    except (OSError, ValueError, TypeError):
        pass


def _save() -> None:
    try:
        PATH.parent.mkdir(parents=True, exist_ok=True)
        tmp = PATH.with_suffix(".tmp")
        tmp.write_text(json.dumps(dict(_mem), ensure_ascii=False), encoding="utf-8")
        tmp.replace(PATH)
    except OSError as exc:  # read-only disk: memory cache still works
        logger.debug("llm cache not saved: %s", exc)


def get(k: str) -> Optional[Any]:
    with _lock:
        _load()
        hit = _mem.get(k)
        if not hit or hit[0] < time.time():
            _mem.pop(k, None)
            stats["misses"] += 1
            return None
        _mem.move_to_end(k)
        stats["hits"] += 1
        return hit[1]


def put(k: str, value: Any, ttl_s: float) -> None:
    if value in (None, "", {}, []):
        return  # never cache a failure
    with _lock:
        _load()
        _mem[k] = (time.time() + ttl_s, value)
        _mem.move_to_end(k)
        while len(_mem) > MAX_ENTRIES:
            _mem.popitem(last=False)
        _save()


def clear() -> None:
    with _lock:
        _mem.clear()
        _save()
