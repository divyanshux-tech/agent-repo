"""
/api/v2/agent — natural-language chat (streamed) and the live voice socket, plus the caller's history.
Both agents use the same persona, the same tool registry, and the same per-user history and memory.

Who is calling: `Authorization: Bearer <Clerk session token>` when signed in; always
`X-Device-Id: <random id the browser keeps>` so guests can be counted for the free trial.
"""
import asyncio
import json
import logging
import os
import re
import uuid
from typing import List, Literal, Optional

from fastapi import APIRouter, Header, HTTPException, Request, WebSocket
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from services import history
from services.agent.chat_agent import run_chat
from services.agent.live_gateway import _send, run_live_session
from services.auth import client_ip, identify

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Agent"])

UUID_RE = r"^[0-9a-fA-F-]{36}$"
HELLO_TIMEOUT_S = 8


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=8000)


class ChatBody(BaseModel):
    messages: List[ChatTurn] = Field(min_length=1, max_length=60)
    thread_id: Optional[str] = Field(default=None, pattern=UUID_RE)


async def _who(request: Request, authorization: Optional[str], x_device_id: Optional[str]):
    return await identify(authorization, x_device_id, client_ip(request.headers, request.client.host if request.client else None))


def _login_required(message: str, kind: str):
    return JSONResponse(status_code=401, content={"error": "login_required", "kind": kind, "message": message})


@router.post("/chat")
async def chat(body: ChatBody, request: Request, authorization: Optional[str] = Header(None),
               x_device_id: Optional[str] = Header(None)):
    ident = await _who(request, authorization, x_device_id)
    thread_id = (body.thread_id or str(uuid.uuid4())).lower()
    gate = await history.admit(ident, "chat", thread_id)
    if not gate.ok:
        return _login_required(gate.message, "chat")

    messages = [m.model_dump() for m in body.messages]
    question = messages[-1]["content"] if messages[-1]["role"] == "user" else ""
    thread = await history.ensure_thread(ident, thread_id, "chat", question)
    fresh = thread.get("last_message") is None
    memory = await history.recall(ident, exclude=thread_id) if fresh or len(messages) <= 1 else ""
    if question:
        await history.add_message(ident, thread_id, "user", question)
    free = await history.free_left(ident)

    async def stream():
        answer, results = "", []
        try:
            yield json.dumps({"type": "thread", "id": thread_id, "title": thread.get("title"),
                              "signed_in": ident.signed_in, "free": free}) + "\n"
            async for event in run_chat(messages, memory=memory):
                if event.get("type") in ("message", "error"):
                    answer = event.get("content") or answer
                elif event.get("type") == "tool_result":
                    results.append({k: event.get(k) for k in ("tool", "ui_event", "data", "attribution")})
                yield json.dumps(event, ensure_ascii=False, default=str) + "\n"
        finally:
            # saved even if the user pressed Stop halfway
            if answer or results:
                try:
                    await asyncio.shield(history.add_message(ident, thread_id, "assistant", answer, results=results))
                except Exception as exc:
                    logger.warning("chat answer not saved: %s", exc)

    return StreamingResponse(stream(), media_type="application/x-ndjson")


# ── history ──────────────────────────────────────────────────────────────────
class RenameBody(BaseModel):
    title: str = Field(min_length=1, max_length=120)


@router.get("/threads")
async def threads(request: Request, authorization: Optional[str] = Header(None), x_device_id: Optional[str] = Header(None)):
    ident = await _who(request, authorization, x_device_id)
    return {"signed_in": ident.signed_in, "free": await history.free_left(ident),
            "limits": {"chat": history.FREE_CHAT_SESSIONS, "voice": history.FREE_VOICE_SESSIONS},
            "threads": await history.list_threads(ident)}


@router.get("/threads/{thread_id}")
async def thread(thread_id: str, request: Request, authorization: Optional[str] = Header(None),
                 x_device_id: Optional[str] = Header(None)):
    if not re.fullmatch(UUID_RE, thread_id):
        raise HTTPException(404, "Not found")
    ident = await _who(request, authorization, x_device_id)
    found = await history.get_messages(ident, thread_id.lower())
    if not found:
        raise HTTPException(404, "Not found")
    return found


@router.patch("/threads/{thread_id}")
async def rename_thread(thread_id: str, body: RenameBody, request: Request, authorization: Optional[str] = Header(None),
                        x_device_id: Optional[str] = Header(None)):
    ident = await _who(request, authorization, x_device_id)
    if not re.fullmatch(UUID_RE, thread_id) or not await history.rename(ident, thread_id.lower(), body.title):
        raise HTTPException(404, "Not found")
    return {"ok": True}


@router.delete("/threads/{thread_id}")
async def delete_thread(thread_id: str, request: Request, authorization: Optional[str] = Header(None),
                        x_device_id: Optional[str] = Header(None)):
    ident = await _who(request, authorization, x_device_id)
    if not re.fullmatch(UUID_RE, thread_id) or not await history.delete(ident, thread_id.lower()):
        raise HTTPException(404, "Not found")
    return {"ok": True}


@router.post("/threads/claim")
async def claim(request: Request, authorization: Optional[str] = Header(None), x_device_id: Optional[str] = Header(None)):
    """Right after sign-in: move this device's guest conversations into the account."""
    ident = await _who(request, authorization, x_device_id)
    if not ident.signed_in:
        raise HTTPException(401, "Sign in first")
    return {"moved": await history.claim_guest_threads(ident)}


# ── live voice ───────────────────────────────────────────────────────────────
def _origin_allowed(origin: str | None) -> bool:
    allowed = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]
    if not allowed or "*" in allowed or origin is None:
        return True
    local = origin.startswith(("http://localhost", "http://127.0.0.1"))
    return origin in allowed or local


@router.websocket("/live")
async def live(ws: WebSocket):
    if not _origin_allowed(ws.headers.get("origin")):
        await ws.close(code=4403)
        return
    await ws.accept()
    try:
        # first frame says who is calling; the token never goes in the URL (URLs end up in logs)
        try:
            hello = json.loads(await asyncio.wait_for(ws.receive_text(), HELLO_TIMEOUT_S))
        except (asyncio.TimeoutError, ValueError):
            hello = {}
        if hello.get("type") != "hello":
            hello = {}
        ident = await identify(hello.get("token"), hello.get("device"),
                               client_ip(ws.headers, ws.client.host if ws.client else None))
        thread_id = str(hello.get("thread") or "").lower()
        if not re.fullmatch(UUID_RE, thread_id):
            thread_id = str(uuid.uuid4())
        gate = await history.admit(ident, "voice", thread_id)
        if not gate.ok:
            await _send(ws, {"type": "login_required", "message": gate.message})
            await ws.close(code=4401)
            return
        thread = await history.ensure_thread(ident, thread_id, "voice")
        memory = await history.recall(ident, exclude=thread_id)
        await _send(ws, {"type": "session", "thread": thread_id, "title": thread.get("title"),
                         "signed_in": ident.signed_in, "free": await history.free_left(ident)})
        await run_live_session(ws, language=ws.query_params.get("lang", "auto")[:12],
                               voice=ws.query_params.get("voice"),
                               interpret_to=(ws.query_params.get("interpret") or "")[:24] or None,
                               memory=memory, recorder=history.VoiceRecorder(ident, thread_id))
    except Exception:
        logger.exception("live socket failed")
        try:
            await _send(ws, {"type": "error", "message": "Voice session dropped."})
        except Exception:
            pass
    finally:
        try:
            await ws.close()
        except Exception:
            pass
