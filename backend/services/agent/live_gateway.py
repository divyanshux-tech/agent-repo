"""
Full-duplex Gemini Live proxy.

Browser ⇄ this server ⇄ Gemini Live. The API key never reaches the browser.

Browser → server (JSON text frames)
  {"type": "audio", "data": <base64 PCM16 mono 16 kHz>}
  {"type": "text", "text": "..."}            typed message mid-call
  {"type": "stop"}

Server → browser
  {"type": "ready"}
  {"type": "audio", "data": <base64 PCM16 mono 24 kHz>}
  {"type": "user_text", "text"}               live transcript of the user
  {"type": "agent_text", "text"}              live transcript of Nura
  {"type": "interrupted"}                     user barged in: stop playback
  {"type": "turn_complete"}
  {"type": "tool_step", "tool", "message", "status"}
  {"type": "tool_result", "tool", "ui_event", "data", "attribution"}
  {"type": "error", "message"}
  {"type": "closed", "reason"}
"""
from __future__ import annotations

import asyncio
import base64
import json
import logging
import os

from fastapi import WebSocket, WebSocketDisconnect

from services.agent.chat_agent import TOOL_LABELS, _get_client, compact
from services.agent.persona import voice_system_prompt
from services.tools import registry

logger = logging.getLogger(__name__)

LIVE_MODELS = [m for m in [
    os.environ.get("GEMINI_LIVE_MODEL"),
    "gemini-3.1-flash-live-preview",
    "gemini-2.5-flash-native-audio-preview-12-2025",
] if m]
VOICE_NAME = os.environ.get("GEMINI_LIVE_VOICE", "Aoede")
SESSION_LIMIT_S = int(os.environ.get("LIVE_SESSION_LIMIT_S", "600"))
MAX_AUDIO_FRAME = 64 * 1024


def _config():
    from google.genai import types
    return types.LiveConnectConfig(
        response_modalities=["AUDIO"],
        system_instruction=voice_system_prompt(),
        speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=VOICE_NAME))
        ),
        tools=[types.Tool(function_declarations=registry.declarations())],
        input_audio_transcription=types.AudioTranscriptionConfig(),
        output_audio_transcription=types.AudioTranscriptionConfig(),
    )


async def _send(ws: WebSocket, payload: dict) -> None:
    await ws.send_text(json.dumps(payload, ensure_ascii=False, default=str))


async def _run_tools(ws: WebSocket, session, calls) -> None:
    from google.genai import types

    async def one(fc):
        await _send(ws, {"type": "tool_step", "tool": fc.name, "message": TOOL_LABELS.get(fc.name, fc.name), "status": "running"})
        result = await registry.run(fc.name, dict(fc.args or {}))
        failed = isinstance(result.data, dict) and "error" in result.data
        await _send(ws, {"type": "tool_step", "tool": fc.name, "message": TOOL_LABELS.get(fc.name, fc.name),
                         "status": "error" if failed else "done"})
        if result.ui_event and not failed:
            await _send(ws, {"type": "tool_result", "tool": fc.name, "ui_event": result.ui_event,
                             "data": result.data, "attribution": result.attribution})
        return types.FunctionResponse(id=fc.id, name=fc.name,
                                      response={"result": compact(result.data, max_list=5, max_chars=4000),
                                                "say": result.speak})

    responses = await asyncio.gather(*(one(fc) for fc in calls))
    await session.send_tool_response(function_responses=list(responses))


async def _upstream(ws: WebSocket, session) -> None:
    from google.genai import types
    while True:
        raw = await ws.receive_text()
        try:
            msg = json.loads(raw)
        except ValueError:
            continue
        kind = msg.get("type")
        if kind == "audio" and msg.get("data"):
            chunk = base64.b64decode(msg["data"])
            if len(chunk) <= MAX_AUDIO_FRAME:
                await session.send_realtime_input(audio=types.Blob(data=chunk, mime_type="audio/pcm;rate=16000"))
        elif kind == "text" and (msg.get("text") or "").strip():
            await session.send_realtime_input(text=msg["text"].strip()[:2000])
        elif kind == "stop":
            return


async def _downstream(ws: WebSocket, session) -> None:
    tool_tasks: set[asyncio.Task] = set()
    while True:
        async for msg in session.receive():
            sc = msg.server_content
            if sc:
                if sc.interrupted:
                    await _send(ws, {"type": "interrupted"})
                if sc.input_transcription and sc.input_transcription.text:
                    await _send(ws, {"type": "user_text", "text": sc.input_transcription.text})
                if sc.output_transcription and sc.output_transcription.text:
                    await _send(ws, {"type": "agent_text", "text": sc.output_transcription.text})
                if sc.model_turn:
                    for part in sc.model_turn.parts or []:
                        if part.inline_data and part.inline_data.data:
                            await _send(ws, {"type": "audio", "data": base64.b64encode(part.inline_data.data).decode()})
                if sc.turn_complete:
                    await _send(ws, {"type": "turn_complete"})
            if msg.tool_call and msg.tool_call.function_calls:
                task = asyncio.create_task(_run_tools(ws, session, msg.tool_call.function_calls))
                tool_tasks.add(task)
                task.add_done_callback(tool_tasks.discard)
            if msg.go_away:
                await _send(ws, {"type": "closed", "reason": "session_limit"})
                return


async def run_live_session(ws: WebSocket) -> None:
    client = _get_client()
    last_error = None
    for model in LIVE_MODELS:
        try:
            async with client.aio.live.connect(model=model, config=_config()) as session:
                logger.info("live session started on %s", model)
                await _send(ws, {"type": "ready", "model": model})
                up = asyncio.create_task(_upstream(ws, session))
                down = asyncio.create_task(_downstream(ws, session))
                done, pending = await asyncio.wait({up, down}, timeout=SESSION_LIMIT_S,
                                                   return_when=asyncio.FIRST_COMPLETED)
                for t in pending:
                    t.cancel()
                for t in done:
                    exc = t.exception()
                    if exc and not isinstance(exc, WebSocketDisconnect):
                        logger.warning("live session ended with %s: %s", type(exc).__name__, exc)
                if not done:
                    await _send(ws, {"type": "closed", "reason": "time_limit"})
                return
        except WebSocketDisconnect:
            return
        except Exception as exc:  # try the next model
            last_error = exc
            logger.warning("live connect on %s failed: %s", model, exc)
    await _send(ws, {"type": "error", "message": "Voice is unavailable right now. You can keep chatting by typing.",
                     "detail": type(last_error).__name__ if last_error else None})
