"""
Conversation history, cross-session memory and the free trial, for chat and live voice alike.

Every conversation is a thread (kind "chat" or "voice") owned by a Clerk user id, or by
"guest:<device>" before sign-in. Threads and messages live in Supabase (tables agent_threads and
agent_messages, see db/setup_all.sql (or db/migrations/012_agent_history.sql)). Without Supabase, or before the migration
has run, an in-memory store keeps the app working (history then lasts until the server restarts).

Free trial: a guest may start FREE_CHAT_SESSIONS chat threads and FREE_VOICE_SESSIONS voice
sessions (default 2 each), each chat thread up to FREE_CHAT_TURNS questions. Counted per device and
per IP (IP limit = 3 × the device limit, so a shared Wi-Fi isn't locked out). After that: sign in.
Signed-in users have no limit. Signing in hands the device's guest threads over to the account.

Memory: when a signed-in user starts a new chat or voice session, the agent is told what their
recent conversations were about, so "wahi Kerala wala plan" just works.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional

from services.auth import Identity

logger = logging.getLogger(__name__)

FREE_CHAT_SESSIONS = int(os.environ.get("FREE_CHAT_SESSIONS", "2"))
FREE_VOICE_SESSIONS = int(os.environ.get("FREE_VOICE_SESSIONS", "2"))
FREE_CHAT_TURNS = int(os.environ.get("FREE_CHAT_TURNS", "15"))
IP_FACTOR = 3
MAX_RESULTS_BYTES = 400_000
TITLE_LEN = 80


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def title_from(text: str) -> str:
    t = " ".join((text or "").split())
    return (t[:TITLE_LEN - 1] + "…") if len(t) > TITLE_LEN else (t or "New conversation")


def _safe_results(results: Optional[list]) -> Optional[list]:
    """Cards to re-show when the thread is opened again; dropped if absurdly large."""
    if not results:
        return None
    try:
        text = json.dumps(results, ensure_ascii=False, default=str)
    except (TypeError, ValueError):
        return None
    return json.loads(text) if len(text) <= MAX_RESULTS_BYTES else None


# ── stores ───────────────────────────────────────────────────────────────────
class MemoryStore:
    """Process-local fallback with the same behaviour as the Supabase store."""

    def __init__(self):
        self.threads: dict[str, dict] = {}
        self.messages: dict[str, list[dict]] = {}
        self.lock = threading.Lock()

    def get_thread(self, tid):
        t = self.threads.get(tid)
        return dict(t) if t and not t.get("is_deleted") else None

    def create_thread(self, tid, owner, kind, title, guest_ip):
        with self.lock:
            now = _now()
            self.threads[tid] = {"id": tid, "owner": owner, "kind": kind, "title": title, "last_message": None,
                                 "guest_ip": guest_ip, "created_at": now, "updated_at": now, "is_deleted": False}
            self.messages.setdefault(tid, [])

    def update_thread(self, tid, **fields):
        with self.lock:
            if tid in self.threads:
                self.threads[tid].update(fields, updated_at=_now())

    def add_message(self, tid, owner, role, content, results=None):
        with self.lock:
            msgs = self.messages.setdefault(tid, [])
            msgs.append({"id": len(msgs) + 1, "thread_id": tid, "owner": owner, "role": role, "content": content,
                         "results": results, "created_at": _now()})

    def list_threads(self, owner, limit):
        rows = [dict(t) for t in self.threads.values() if t["owner"] == owner and not t["is_deleted"]]
        rows.sort(key=lambda t: t["updated_at"], reverse=True)
        return rows[:limit]

    def thread_messages(self, tid):
        return [dict(m) for m in self.messages.get(tid, [])]

    def count_user_messages(self, tid):
        return sum(1 for m in self.messages.get(tid, []) if m["role"] == "user")

    def count_threads(self, kind, owner=None, guest_ip=None):
        return sum(1 for t in self.threads.values() if t["kind"] == kind
                   and (owner is None or t["owner"] == owner) and (guest_ip is None or t["guest_ip"] == guest_ip))

    def reassign(self, from_owner, to_owner):
        with self.lock:
            moved = 0
            for t in self.threads.values():
                if t["owner"] == from_owner:
                    t["owner"], t["guest_ip"] = to_owner, None
                    moved += 1
            for msgs in self.messages.values():
                for m in msgs:
                    if m["owner"] == from_owner:
                        m["owner"] = to_owner
            return moved


class SupabaseStore:
    T, M = "agent_threads", "agent_messages"

    def __init__(self, client):
        self.db = client

    def get_thread(self, tid):
        rows = self.db.table(self.T).select("*").eq("id", tid).eq("is_deleted", False).limit(1).execute().data
        return rows[0] if rows else None

    def create_thread(self, tid, owner, kind, title, guest_ip):
        self.db.table(self.T).insert({"id": tid, "owner": owner, "kind": kind, "title": title,
                                      "guest_ip": guest_ip}).execute()

    def update_thread(self, tid, **fields):
        self.db.table(self.T).update({**fields, "updated_at": _now()}).eq("id", tid).execute()

    def add_message(self, tid, owner, role, content, results=None):
        self.db.table(self.M).insert({"thread_id": tid, "owner": owner, "role": role, "content": content,
                                      "results": results}).execute()

    def list_threads(self, owner, limit):
        return (self.db.table(self.T).select("id,kind,title,last_message,created_at,updated_at")
                .eq("owner", owner).eq("is_deleted", False).order("updated_at", desc=True).limit(limit).execute().data)

    def thread_messages(self, tid):
        return (self.db.table(self.M).select("id,role,content,results,created_at")
                .eq("thread_id", tid).order("id").limit(500).execute().data)

    def count_user_messages(self, tid):
        return self.db.table(self.M).select("id", count="exact").eq("thread_id", tid).eq("role", "user").execute().count or 0

    def count_threads(self, kind, owner=None, guest_ip=None):
        q = self.db.table(self.T).select("id", count="exact").eq("kind", kind)
        if owner is not None:
            q = q.eq("owner", owner)
        if guest_ip is not None:
            q = q.eq("guest_ip", guest_ip)
        return q.execute().count or 0

    def reassign(self, from_owner, to_owner):
        moved = self.db.table(self.T).update({"owner": to_owner, "guest_ip": None}).eq("owner", from_owner).execute().data
        self.db.table(self.M).update({"owner": to_owner}).eq("owner", from_owner).execute()
        return len(moved or [])


_memory = MemoryStore()
_store = None
_degraded = False


def _pick_store():
    global _store
    if _store is None:
        try:
            from db.supabase_client import get_supabase
            _store = SupabaseStore(get_supabase())
        except Exception:
            logger.warning("History: Supabase not configured, keeping history in memory only.")
            _store = _memory
    return _memory if _degraded else _store


async def _run(op: str, *args, **kwargs):
    """Run a store call off the event loop. If Supabase fails (e.g. the migration was never run),
    switch to memory for the rest of this process and say so once."""
    global _degraded
    store = _pick_store()
    try:
        return await asyncio.to_thread(getattr(store, op), *args, **kwargs)
    except Exception as exc:
        if store is _memory:
            raise
        _degraded = True
        logger.error("History: Supabase call %s failed (%s). Run db/setup_all.sql (or db/migrations/012_agent_history.sql). "
                     "Using in-memory history until restart.", op, str(exc)[:200])
        return await asyncio.to_thread(getattr(_memory, op), *args, **kwargs)


# ── free trial ───────────────────────────────────────────────────────────────
@dataclass
class Gate:
    ok: bool
    message: str = ""


def _limit(kind: str) -> int:
    return FREE_CHAT_SESSIONS if kind == "chat" else FREE_VOICE_SESSIONS


async def free_left(ident: Identity) -> dict:
    """What a guest has left; signed-in users are unlimited (None)."""
    if ident.signed_in:
        return {"chat": None, "voice": None}
    out = {}
    for kind in ("chat", "voice"):
        used = await _run("count_threads", kind, owner=ident.owner)
        out[kind] = max(0, _limit(kind) - used)
    return out


async def admit(ident: Identity, kind: str, thread_id: str) -> Gate:
    """May this caller start (or continue) this thread?"""
    thread = await _run("get_thread", thread_id)
    if thread and thread["owner"] != ident.owner:
        return Gate(False, "This conversation belongs to another account.")
    if ident.signed_in:
        return Gate(True)
    if thread:  # a guest continuing one of their free threads
        if kind == "chat" and await _run("count_user_messages", thread_id) >= FREE_CHAT_TURNS:
            return Gate(False, "That's the end of this free conversation. Log in to keep going — it's free, "
                               "and your chats and voice sessions will be saved.")
        return Gate(True)
    used = await _run("count_threads", kind, owner=ident.owner)
    used_ip = await _run("count_threads", kind, guest_ip=ident.ip)
    if used >= _limit(kind) or used_ip >= _limit(kind) * IP_FACTOR:
        what = "chats" if kind == "chat" else "voice sessions"
        return Gate(False, f"You've used your {_limit(kind)} free {what}. Log in with your email to keep going — "
                           "it's free, and your history will be saved across devices.")
    return Gate(True)


# ── threads and messages ─────────────────────────────────────────────────────
async def ensure_thread(ident: Identity, thread_id: str, kind: str, first_text: str = "") -> dict:
    thread = await _run("get_thread", thread_id)
    if thread:
        return thread
    title = title_from(first_text) if first_text else ("Voice session" if kind == "voice" else "New conversation")
    await _run("create_thread", thread_id, ident.owner, kind, title, None if ident.signed_in else ident.ip)
    return {"id": thread_id, "owner": ident.owner, "kind": kind, "title": title}


async def add_message(ident: Identity, thread_id: str, role: str, content: str, results: Optional[list] = None,
                      retitle: bool = False) -> None:
    content = (content or "").strip()
    if not content and not results:
        return
    await _run("add_message", thread_id, ident.owner, role, content[:20000], _safe_results(results))
    fields = {"last_message": title_from(content)} if content else {}
    if retitle and content:
        fields["title"] = title_from(content)
    if fields:
        await _run("update_thread", thread_id, **fields)


async def list_threads(ident: Identity, limit: int = 60) -> list[dict]:
    rows = await _run("list_threads", ident.owner, limit)
    return [{k: r.get(k) for k in ("id", "kind", "title", "last_message", "created_at", "updated_at")} for r in rows]


async def get_messages(ident: Identity, thread_id: str) -> Optional[dict]:
    thread = await _run("get_thread", thread_id)
    if not thread or thread["owner"] != ident.owner:
        return None
    msgs = await _run("thread_messages", thread_id)
    return {"thread": {k: thread.get(k) for k in ("id", "kind", "title", "created_at", "updated_at")},
            "messages": [{k: m.get(k) for k in ("role", "content", "results", "created_at")} for m in msgs]}


async def rename(ident: Identity, thread_id: str, title: str) -> bool:
    thread = await _run("get_thread", thread_id)
    if not thread or thread["owner"] != ident.owner:
        return False
    await _run("update_thread", thread_id, title=title_from(title))
    return True


async def delete(ident: Identity, thread_id: str) -> bool:
    thread = await _run("get_thread", thread_id)
    if not thread or thread["owner"] != ident.owner:
        return False
    await _run("update_thread", thread_id, is_deleted=True)
    return True


async def claim_guest_threads(ident: Identity) -> int:
    """After sign-in: the threads this device made as a guest now belong to the account."""
    if not ident.signed_in or not ident.device:
        return 0
    return await _run("reassign", f"guest:{ident.device}", ident.user_id)


# ── memory across sessions ───────────────────────────────────────────────────
async def recall(ident: Identity, exclude: Optional[str] = None, limit: int = 8) -> str:
    """A short note for the agent about this user's recent conversations ('' for guests / first visit)."""
    if not ident.signed_in:
        return ""
    try:
        rows = [t for t in await list_threads(ident, limit + 1) if t["id"] != exclude][:limit]
    except Exception:
        return ""
    if not rows:
        return ""
    lines = []
    for t in rows:
        when = (t.get("updated_at") or "")[:10]
        last = t.get("last_message") or ""
        tail = f" — last: {last}" if last and last != t.get("title") else ""
        lines.append(f"- {when} ({t['kind']}): {t['title']}{tail}")
    return ("\n\nReturning traveller. Their recent conversations with you, newest first:\n" + "\n".join(lines) +
            "\nUse this like a friend who remembers: refer back when it helps (\"last time you were looking at "
            "Kerala — still on?\"), never recite the list, and ask before assuming it's the same trip.")


class VoiceRecorder:
    """Collects the live transcript and saves one user line and one agent line per turn."""

    def __init__(self, ident: Identity, thread_id: str):
        self.ident, self.thread_id = ident, thread_id
        self.user, self.agent, self.tools = [], [], []
        self.turns = 0

    def heard(self, text: str):
        self.user.append(text)

    def typed(self, text: str):
        self.user.append(" " + text)

    def said(self, text: str):
        self.agent.append(text)

    def tool(self, name: str):
        if name not in self.tools:
            self.tools.append(name)

    async def flush(self):
        user, agent = "".join(self.user).strip(), "".join(self.agent).strip()
        tools = self.tools[:]
        self.user, self.agent, self.tools = [], [], []
        if not user and not agent:
            return
        try:
            if user:
                await add_message(self.ident, self.thread_id, "user", user, retitle=self.turns == 0)
            if agent or tools:
                await add_message(self.ident, self.thread_id, "assistant", agent,
                                  results=[{"tool": t} for t in tools] or None)
            self.turns += 1
        except Exception as exc:  # history is a bonus; never break the call over it
            logger.warning("voice transcript not saved: %s", exc)
