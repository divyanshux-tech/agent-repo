"""
/api/v2/agent — natural-language chat (streamed) and the live voice socket.
Both use the same persona and the same tool registry.
"""
import json
import logging
import os
from typing import List, Literal

from fastapi import APIRouter, WebSocket
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from services.agent.chat_agent import run_chat
from services.agent.live_gateway import _send, run_live_session

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Agent"])


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=8000)


class ChatBody(BaseModel):
    messages: List[ChatTurn] = Field(min_length=1, max_length=60)


@router.post("/chat")
async def chat(body: ChatBody):
    async def stream():
        async for event in run_chat([m.model_dump() for m in body.messages]):
            yield json.dumps(event, ensure_ascii=False, default=str) + "\n"
    return StreamingResponse(stream(), media_type="application/x-ndjson")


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
        await run_live_session(ws, language=ws.query_params.get("lang", "auto")[:12],
                               voice=ws.query_params.get("voice"),
                               interpret_to=(ws.query_params.get("interpret") or "")[:24] or None)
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
