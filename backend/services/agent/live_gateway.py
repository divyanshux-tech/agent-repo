"""
Full-duplex Gemini Live proxy.

Browser ⇄ this server ⇄ Gemini Live. The API key never reaches the browser.

Browser → server (JSON text frames)
  {"type": "hello", "token", "device", "thread"}  first frame: who is calling (Clerk token or guest
                                             device id) and the voice thread to save into; see routers/agent.py
  {"type": "audio", "data": <base64 PCM16 mono 16 kHz>}
  {"type": "text", "text": "...", "cue"?}    typed message mid-call (cue: hidden prompt, not saved)
  {"type": "view_result", "id", "result"}    the viewer's answer to a view_command
  {"type": "view_context", "image_url", "label", "lat", "lon", "heading"}
                                             the picture now on screen; the server fetches it
                                             (allowlisted hosts only) and shows it to Gemini
  {"type": "stop"}

Server → browser
  {"type": "login_required", "message"}      free voice sessions used up; the socket then closes (4401)
  {"type": "session", "thread", "signed_in", "free"}  accepted: the thread id and what a guest has left
  {"type": "ready"}
  {"type": "audio", "data": <base64 PCM16 mono 24 kHz>}
  {"type": "user_text", "text"}               live transcript of the user
  {"type": "agent_text", "text"}              live transcript of Nura
  {"type": "interrupted"}                     user barged in: stop playback
  {"type": "turn_complete"}
  {"type": "tool_step", "tool", "message", "status"}
  {"type": "tool_result", "tool", "ui_event", "data", "attribution"}
  {"type": "view_command", "id", "tool", "args"}   ask the open viewer to move; it replies with view_result
  {"type": "error", "message"}
  {"type": "closed", "reason"}

Moving the view is a question with an answer, not a fire-and-forget event: only
the browser knows which view is open, which viewpoints it has and whether a flat
photo can turn any further. So switch_view / control_view are answered by the
browser, and that answer is the tool result Nura speaks from. She never says
she has moved somewhere she has not.
"""
from __future__ import annotations

import asyncio
import base64
import json
import logging
import os
from typing import Optional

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
# Gemini Live prebuilt voices that sound natural in Indian languages
VOICES = {"Aoede", "Kore", "Leda", "Zephyr", "Puck", "Charon", "Fenrir", "Orus"}
SESSION_LIMIT_S = int(os.environ.get("LIVE_SESSION_LIMIT_S", "600"))
MAX_AUDIO_FRAME = 64 * 1024


def _config(language: str = "auto", voice: str | None = None, interpret_to: str | None = None, memory: str = ""):
    from google.genai import types
    voice = voice if voice in VOICES else VOICE_NAME
    return types.LiveConnectConfig(
        response_modalities=["AUDIO"],
        system_instruction=voice_system_prompt(language, interpret_to) + ("" if interpret_to else (memory or "")),
        speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice))
        ),
        tools=[types.Tool(function_declarations=registry.declarations())],
        input_audio_transcription=types.AudioTranscriptionConfig(),
        output_audio_transcription=types.AudioTranscriptionConfig(),
    )


async def _send(ws: WebSocket, payload: dict) -> None:
    await ws.send_text(json.dumps(payload, ensure_ascii=False, default=str))


BROWSER_TOOLS = {"switch_view", "control_view", "look_around", "export_itinerary_pdf", "open_document"}
BROWSER_TIMEOUT_S = 4.0

# Only images from the view providers are fetched for Nura's "eyes" (no open fetch = no SSRF).
VIEW_IMAGE_HOSTS = ("upload.wikimedia.org", ".fbcdn.net", ".mapillary.com")
VIEW_IMAGE_MAX = 3 * 1024 * 1024
VIEW_IMAGE_MIN_GAP_S = 2.5


def _allowed_image(url: str) -> bool:
    from urllib.parse import urlparse
    try:
        u = urlparse(url)
    except ValueError:
        return False
    host = (u.hostname or "").lower()
    return u.scheme == "https" and any(host == h.lstrip(".") or host.endswith(h) for h in VIEW_IMAGE_HOSTS)


async def _fetch_view_image(url: str) -> bytes | None:
    import httpx
    if not _allowed_image(url):
        return None
    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=False) as client:
            async with client.stream("GET", url, headers={"User-Agent": "NuraTravelGuide/1.0"}) as resp:
                if resp.status_code != 200 or not resp.headers.get("content-type", "").startswith("image/jpeg"):
                    return None
                buf = bytearray()
                async for chunk in resp.aiter_bytes():
                    buf += chunk
                    if len(buf) > VIEW_IMAGE_MAX:
                        return None
                return bytes(buf)
    except httpx.HTTPError:
        return None


class ViewEyes:
    """Shows Nura the picture now on screen, once per view, so she can describe the street for real."""

    def __init__(self, session):
        self.session = session
        self.last_url = ""
        self.last_at = 0.0
        self.task: asyncio.Task | None = None

    def look(self, msg: dict) -> None:
        street_id = str(msg.get("mapillary_id") or "")
        url = str(msg.get("image_url") or "")
        key = street_id or url
        loop = asyncio.get_running_loop()
        if not key or key == self.last_url or loop.time() - self.last_at < VIEW_IMAGE_MIN_GAP_S:
            return
        self.last_url, self.last_at = key, loop.time()
        if self.task and not self.task.done():
            self.task.cancel()
        self.task = asyncio.create_task(self._send(url, street_id, str(msg.get("label") or "")[:120]))

    async def _send(self, url: str, street_id: str, label: str) -> None:
        from google.genai import types
        if street_id:  # walking a street: look up this capture's thumbnail ourselves
            from services.providers.panorama import mapillary_thumb
            url = await mapillary_thumb(street_id) or url
        jpeg = await _fetch_view_image(url)
        if not jpeg:
            return
        try:
            await self.session.send_realtime_input(video=types.Blob(data=jpeg, mime_type="image/jpeg"))
            logger.debug("sent view image for %s (%d bytes)", label, len(jpeg))
        except Exception as exc:  # seeing is a bonus; never break the call over it
            logger.info("view image not sent: %s", exc)


async def _look_around(answer: dict) -> dict:
    """The page says where the viewer stands and faces; add what is really around that spot."""
    from services.tools.companion_tools import surroundings
    lat, lon = answer.get("lat"), answer.get("lng", answer.get("lon"))
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
        return answer
    heading = answer.get("heading")
    try:
        around = await surroundings(float(lat), float(lon), float(heading) if isinstance(heading, (int, float)) else None)
    except Exception as exc:  # map lookup failed: still answer with what the screen said
        logger.info("surroundings failed: %s", exc)
        return answer
    return {**answer, **around}


async def _walk_from_view(browser: "BrowserLink", args: dict) -> Optional[dict]:
    """walk_to in live voice: start where the open street view stands, and have the page walk the steps.

    Returns None when no street view is open, so the caller falls back to the plain tool (which needs from_place).
    """
    from services.tools.trip_tools import plan_walk
    place = str(args.get("place") or "").strip()
    if not place:
        return {"unavailable": "Which place should we walk to?"}
    here = await browser.ask("look_around", {})
    lat, lon = here.get("lat"), here.get("lng", here.get("lon"))
    if "unavailable" in here or not here.get("street_level") or not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
        return None
    try:
        plan = await plan_walk(float(lat), float(lon), place, args.get("city") or here.get("place"))
    except Exception as exc:  # geocoding or imagery failed
        logger.info("walk plan failed: %s", exc)
        return {"unavailable": f"I couldn't find {place} near here."}
    if plan.get("too_far"):
        return {"unavailable": plan["too_far"], "target": plan["target"]}
    if len(plan["steps"]) < 2:
        return {"unavailable": f"There's no street-level imagery along the way to {plan['target']['name']}.",
                "target": plan["target"]}
    answer = await browser.ask("walk_to", {"steps": [{"id": s["mapillary_id"], "label": s["label"]} for s in plan["steps"]],
                                           "target": plan["target"]["name"]})
    return {**answer, "target": plan["target"]["name"], "metres": round(plan["km"] * 1000),
            "how": "The view now walks one step every few seconds; describe what you see in each new picture."}


class BrowserLink:
    """Request/reply with the page: send a view_command, wait for its view_result."""

    def __init__(self, ws: WebSocket):
        self.ws = ws
        self.waiting: dict[str, asyncio.Future] = {}
        self.count = 0

    async def ask(self, tool: str, args: dict) -> dict:
        self.count += 1
        rid = f"view-{self.count}"
        fut = asyncio.get_running_loop().create_future()
        self.waiting[rid] = fut
        try:
            await _send(self.ws, {"type": "view_command", "id": rid, "tool": tool, "args": args})
            return await asyncio.wait_for(fut, BROWSER_TIMEOUT_S)
        except asyncio.TimeoutError:
            return {"unavailable": "The screen did not answer in time."}
        finally:
            self.waiting.pop(rid, None)

    def answer(self, rid: str, result) -> None:
        fut = self.waiting.get(rid or "")
        if fut and not fut.done():
            fut.set_result(result if isinstance(result, dict) else {"unavailable": "The viewer did not say."})


async def _run_tools(ws: WebSocket, session, calls, browser: BrowserLink) -> None:
    from google.genai import types

    async def one(fc):
        await _send(ws, {"type": "tool_step", "tool": fc.name, "message": TOOL_LABELS.get(fc.name, fc.name), "status": "running"})
        if fc.name in BROWSER_TOOLS:
            answer = await browser.ask(fc.name, dict(fc.args or {}))
            if fc.name == "look_around" and "unavailable" not in answer:
                answer = await _look_around(answer)
            await _send(ws, {"type": "tool_step", "tool": fc.name, "message": TOOL_LABELS.get(fc.name, fc.name),
                             "status": "error" if "unavailable" in answer else "done"})
            return types.FunctionResponse(id=fc.id, name=fc.name, response={"result": answer})
        if fc.name == "walk_to":
            answer = await _walk_from_view(browser, dict(fc.args or {}))
            if answer is not None:
                await _send(ws, {"type": "tool_step", "tool": fc.name, "message": TOOL_LABELS.get(fc.name, fc.name),
                                 "status": "error" if "unavailable" in answer else "done"})
                return types.FunctionResponse(id=fc.id, name=fc.name, response={"result": answer})
        result = await registry.run(fc.name, dict(fc.args or {}))
        failed = isinstance(result.data, dict) and "error" in result.data
        await _send(ws, {"type": "tool_step", "tool": fc.name, "message": TOOL_LABELS.get(fc.name, fc.name),
                         "status": "error" if failed else "done"})
        if result.ui_event and not failed:
            await _send(ws, {"type": "tool_result", "tool": fc.name, "ui_event": result.ui_event,
                             "data": result.data, "attribution": result.attribution})
        return types.FunctionResponse(id=fc.id, name=fc.name,
                                      response={"result": compact(result.data, max_list=5, max_chars=6000),
                                                "say": result.speak})

    responses = await asyncio.gather(*(one(fc) for fc in calls))
    await session.send_tool_response(function_responses=list(responses))


async def _upstream(ws: WebSocket, session, browser: BrowserLink, recorder=None) -> None:
    from google.genai import types
    eyes = ViewEyes(session)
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
            text = msg["text"].strip()[:2000]
            if recorder and not msg.get("cue"):  # the page's hidden greeting cue isn't the user talking
                recorder.typed(text)
            await session.send_realtime_input(text=text)
        elif kind == "view_result":
            browser.answer(msg.get("id"), msg.get("result"))
        elif kind == "view_context":
            eyes.look(msg)
        elif kind == "stop":
            return


async def _downstream(ws: WebSocket, session, browser: BrowserLink, recorder=None) -> None:
    tool_tasks: set[asyncio.Task] = set()
    while True:
        async for msg in session.receive():
            sc = msg.server_content
            if sc:
                if sc.interrupted:
                    await _send(ws, {"type": "interrupted"})
                if sc.input_transcription and sc.input_transcription.text:
                    if recorder:
                        recorder.heard(sc.input_transcription.text)
                    await _send(ws, {"type": "user_text", "text": sc.input_transcription.text})
                if sc.output_transcription and sc.output_transcription.text:
                    if recorder:
                        recorder.said(sc.output_transcription.text)
                    await _send(ws, {"type": "agent_text", "text": sc.output_transcription.text})
                if sc.model_turn:
                    for part in sc.model_turn.parts or []:
                        if part.inline_data and part.inline_data.data:
                            await _send(ws, {"type": "audio", "data": base64.b64encode(part.inline_data.data).decode()})
                if sc.turn_complete:
                    if recorder:
                        saving = asyncio.create_task(recorder.flush())
                        tool_tasks.add(saving)
                        saving.add_done_callback(tool_tasks.discard)
                    await _send(ws, {"type": "turn_complete"})
            if msg.tool_call and msg.tool_call.function_calls:
                if recorder:
                    for fc in msg.tool_call.function_calls:
                        recorder.tool(fc.name)
                task = asyncio.create_task(_run_tools(ws, session, msg.tool_call.function_calls, browser))
                tool_tasks.add(task)
                task.add_done_callback(tool_tasks.discard)
            if msg.go_away:
                await _send(ws, {"type": "closed", "reason": "session_limit"})
                return


async def run_live_session(ws: WebSocket, language: str = "auto", voice: str | None = None,
                           interpret_to: str | None = None, memory: str = "", recorder=None) -> None:
    """memory: note about the user's earlier conversations; recorder: saves the transcript (services.history)."""
    client = _get_client()
    last_error = None
    for model in LIVE_MODELS:
        try:
            async with client.aio.live.connect(model=model, config=_config(language, voice, interpret_to, memory)) as session:
                logger.info("live session started on %s", model)
                await _send(ws, {"type": "ready", "model": model})
                browser = BrowserLink(ws)
                up = asyncio.create_task(_upstream(ws, session, browser, recorder))
                down = asyncio.create_task(_downstream(ws, session, browser, recorder))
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
                if recorder:  # the last half-finished turn
                    await recorder.flush()
                return
        except WebSocketDisconnect:
            return
        except Exception as exc:  # try the next model
            last_error = exc
            logger.warning("live connect on %s failed: %s", model, exc)
    await _send(ws, {"type": "error", "message": "Voice is unavailable right now. You can keep chatting by typing.",
                     "detail": type(last_error).__name__ if last_error else None})
