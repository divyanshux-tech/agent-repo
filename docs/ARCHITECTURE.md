# NuraTravel — Audit & Target Architecture

AI travel agent for India: one assistant you can **talk to live in Hinglish** or **chat with**, which plans trips, finds routes and fares, checks trains and weather, guides you around a city, and opens a **360° panorama** of where you're going.

This document has four parts:

1. [Codebase audit](#1-codebase-audit) — what was removed, what's left to decide, bugs found
2. [What we take from SafarX](#2-what-we-take-from-safarx) — lessons from a related project
3. [Target architecture](#3-target-architecture) — layers, tool registry, voice pipeline, data providers
4. [Build plan](#4-build-plan) — phases, each one shippable

---

## 1. Codebase audit

### Method

"Unused" was decided by evidence, not by reading:

- **Backend:** walked the import graph (including lazy imports inside functions) from `backend/main.py`. Anything unreachable is dead. Then `vulture` and `ruff` (F401/F811/F841/F821) for unused symbols inside live files, each one grep-verified.
- **Frontend:** walked the import graph from `src/main.jsx`, and checked every npm dependency for a single import.
- **Safety net:** after each step, the backend app was imported (all 42 routes register), `pytest` was run, and the frontend was built.

| Check | Before | After |
|---|---|---|
| `pytest` | 42 passed, **4 failed** | **41 passed, 0 failed** |
| Backend app import | OK, 42 routes | OK, 42 routes |
| Frontend build | OK | OK |

The 4 failures were all tests of dead code (the legacy intent/ambiguity pipeline, and a manual Aviationstack script that pytest picked up by accident).

### Removed

| Area | What | Why it was dead |
|---|---|---|
| Repo root | `agent work/` (Node + Prisma prototype, 30 files) | An earlier separate prototype; nothing in the app imports or runs it |
| Repo root | `scripts/` (3 empty files), `test_groq.py`, `backend/test_aviationstack.py` | Empty stubs / one-off manual scripts |
| Backend voice | `services/voice/providers/*`, `asr_service`, `tts_service`, `vad_service`, `provider_manager`, `telemetry`, `language_service` | Superseded by `gemini_live_gateway` + `voice_gateway`; unreachable |
| Backend NLU | `services/conversation/{intent_parser, ambiguity_manager, date_resolver, entity_resolver, location_resolver, response_formatter}` | Superseded by `nlu_service`; unreachable |
| Backend memory | `services/memory/*` (5 stubs) | Superseded by `services/memory_service.py` |
| Backend misc | `agents/destination_agent.py`, `agents/travel_agent.py`, `models/conversation.py`, `models/trip.py`, `routers/flights.py`, `routers/trains.py` (1-line, never mounted) | Unreachable or duplicated by `agents/travel.py` |
| Backend symbols | `parse_intent` (+3 helpers), `calc_crowd_score`, `generate_text_stream`, `get_scenes_by_city/category`, `_detect_language`, `generate_turn_id`, `get_context_for_prompt`, `get_entity`, `_should_retry_httpx`, `ChatResponse`; 36 unused imports | Defined, never referenced |
| Backend deps | `razorpay`, `reportlab`, `aiohttp`, `python-jose` | Never imported |
| Frontend | 37 files: empty stubs (`hooks/`, `store/`, `AgentChat`, `VoiceButton`…), unused UI kit (`Button`, `Modal`, `Toast`, `PlanCard`…), unused API clients (`activity/expense/itinerary/optimizerService`) | Unreachable from `main.jsx` |
| Frontend deps | `three`, `@react-three/fiber`, `@react-three/drei`, `@clerk/clerk-react`, `zustand`, `@tanstack/react-query`, `react-hook-form` | Never imported |

Everything removed is recoverable from git history (commit `40c0ad09`).

### Kept, but needs a decision

These routers are mounted and work, but **no client calls them**. They are kept because they hold real logic the rebuild may reuse; decide per row:

| Router | Endpoints | Recommendation |
|---|---|---|
| `itinerary`, `optimizer`, `expense`, `activity` | `/api/v1/...` | Fold into the tool registry (§3.2); delete the HTTP routes once chat/voice call the tools directly |
| `destination_agent` | `/api/destination-agent/recommend` | Becomes the `recommend_destinations` tool |
| `bookings`, `trips` | `/bookings`, `/trips` | Replace with the booking-draft flow (§3.6) |
| `companion` | `/api/trips/{id}/checklist`, documents, flight status | Keep for post-booking features (phase 6) |

### Bugs found (not fixed in the cleanup — they change behaviour)

| Severity | Where | Problem |
|---|---|---|
| **High (security)** | `backend/services/auth.py` | Tokens are never verified. It's a Clerk placeholder while the frontend uses Supabase, so any string becomes a user id. Fix in phase 5: verify the Supabase JWT. |
| High | `NuraAgentDashboard.jsx` → `/upload` | Frontend posts PDFs to `/upload`; the backend serves `/chat/upload`. PDF upload always 404s. |
| Medium | `NuraAgentDashboard.jsx` | `setIsLoading?.(false)` references an undeclared variable → `ReferenceError` after every chat reply (in a `finally`, so the UI survives, but it's a thrown error each time). The Stop button also never shows, because `isLoading` is never passed to the input. |
| Medium | `services/voice/voice_gateway.py:799` | Itinerary `budget` is parsed from the request and then ignored. |
| Low | `routers/chat.py:78`, `agents/optimizer.py:127`, `nlu_service.py:664` | Values computed and discarded (`doc_res`, `combinations_list`, `raw_value`) — check intent. |
| Architecture | Voice | The browser doesn't stream mic audio. It uses Web Speech API → sends **text** → Gemini Live only speaks back. Not a true live conversation (see §3.3). |
| Architecture | Voice | Two voice gateways (1,800 lines) with duplicated tool dispatch; chat has a third tool path in `routers/chat.py`. |

---

## 2. What we take from SafarX

SafarX (a related travel project) was studied **only** for its voice agent ("Srishti"), travel data layer, and 360° panoramas. Design lessons, not code, are carried over:

| Lesson | Why it matters |
|---|---|
| **Server-side WebSocket proxy holds the Gemini key**; the browser only ever sees audio | Gemini rejects ephemeral tokens for this flow; a key in the bundle gets stolen |
| **Disable Gemini's automatic voice-activity detection; the browser decides turns** | Gemini hears the agent's own voice through the mic and interrupts itself. Only the browser knows whether the agent is the one talking |
| **Buffer the user's first second of audio until Live setup is acknowledged** | People start talking the instant they tap; otherwise the start of their first sentence is lost |
| **Turn on input + output transcription** | Live captions for both sides in the chat column, for free |
| **Hard session cap (≈5 min) + origin allow-list on the socket** | WebSocket upgrades bypass CORS; a forgotten tab or another site could burn the quota |
| **Tools answered server-side while she's still speaking** | "Let me check…" then the answer, without dead air |
| **Persona written like a front-desk brief**: short spoken sentences, no lists, answer in the language you're asked in, gendered Hindi verbs correct | This is what makes it sound human rather than translated |
| **Every metered provider has a cache TTL sized to how fast the data changes** (live train 60 s, seats 15 min, flight status 90 s) | Free quotas are tiny (≈1,000 calls/month) |
| **Fallback chains across providers** (stays: Booking → Tripadvisor → Agoda) | Free tiers run dry independently |
| **Panoramas: curated → live sources → honest empty state**, and verify that an image is really equirectangular | A 2:1 image isn't necessarily a 360° sphere; bad ones render as a smear |
| **Every licensed image carries its attribution** | Wikimedia/Mapillary licences require it on screen |

Not carried over: SafarX's data files (hidden gems, tours, safety metrics). Reuse them only with the owner's permission and after checking their sources' licences.

---

## 3. Target architecture

### 3.1 Overview

```
                 ┌──────────────────────────── Frontend (React + Vite) ─────────────────────────────┐
                 │  Chat workspace      Voice panel (mic + VAD + PCM player)     360° viewer         │
                 │      │ SSE                │ WebSocket (PCM16 in/out, events)      ▲ UI events      │
                 └──────┼────────────────────┼───────────────────────────────────────┼──────────────┘
                        ▼                    ▼                                       │
┌────────────────────────────────────── Backend (FastAPI) ───────────────────────────┼──────────────┐
│  POST /chat  ──► ChatAgent (Gemini text, function calling)   ──┐                   │              │
│  WS /api/voice/live ─► LiveProxy (Gemini Live audio, tools) ───┼──► ToolRegistry ──┘ UI event bus │
│                                                                │    (one schema, one dispatcher)  │
│                                                                ▼                                   │
│   Tools:  weather · places · food · stays · route · guide · panorama · safety · trains · flights  │
│           buses · itinerary · budget · booking_draft                                               │
│                                                                ▼                                   │
│   Providers (adapters):  cache (TTL) · rate limit · fallback chain · attribution · timeouts       │
│   Open-Meteo · Nominatim · Overpass(OSM) · OSRM · Wikivoyage · Wikimedia Commons · Panoramax ·    │
│   Mapillary · RailRadar · RapidAPI IRCTC · Aviationstack · curated JSON                           │
│                                                                                                    │
│   Supabase: users · trips · messages · memory · booking_drafts       Auth: verify Supabase JWT    │
└────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 One tool registry for chat **and** voice

Today, tools are dispatched in three places (`routers/chat.py`, `voice_gateway.py`, `gemini_live_gateway.py`). The rebuild has **one** registry:

```python
@tool(
    name="weather_forecast",
    description="Weather now and for the next days in an Indian city",
    params={"city": str, "days": int},
    ui_event="SHOW_WEATHER",          # what the UI renders
)
async def weather_forecast(city: str, days: int = 3) -> ToolResult: ...
```

- The registry produces **Gemini function declarations** for both the text model and the Live model from the same definitions.
- Every tool returns a `ToolResult(data, speak, ui_event, attribution)`: `data` for the model, `speak` as a one-line spoken summary, `ui_event` for cards/panels, `attribution` for licensed data.
- Chat streams the `ui_event` over SSE; voice sends it over the WebSocket. The frontend already renders `SHOW_*` events, so both modes get the same cards.

### 3.3 Live voice pipeline (true full-duplex)

```
Browser                                   Backend LiveProxy                     Gemini Live
───────                                   ─────────────────                     ───────────
getUserMedia → AudioWorklet 16 kHz PCM16 ─► buffer until setupComplete ───────► realtimeInput.audio
local VAD (energy + agent-speaking gate)  ─► activityStart / activityEnd ─────► (automatic VAD disabled)
PCM 24 kHz player  ◄────────────────────── serverContent.modelTurn audio ◄──── audio out
captions  ◄─────────────────────────────── input/outputTranscription ◄──────── transcripts
cards / 360° view ◄────────────────────── ToolRegistry result → UI event ◄──── toolCall
barge-in: user speaks while agent talks ─► activityStart (interrupt) ─────────► stops, listens
```

- **Model:** a Gemini Live native-audio model on the free tier (keep the current candidate list; read it from config).
- **Voice + persona:** female Indian voice (`Aoede`/`Leda`), Hinglish by default, follows the user's language. Spoken style: short sentences, no lists, numbers said naturally ("barah sau rupaye").
- **Limits:** 5-minute session cap with a spoken warning at 4:30; origin allow-list; one live session per user.
- **Fallback:** if Live is unavailable, keep today's path (browser STT → text agent → Edge TTS) so voice never just fails.

### 3.4 Features → tools → free providers

| Feature | Tool(s) | Provider (free) | Key? | Honest limits |
|---|---|---|---|---|
| Weather & best season | `weather_forecast`, `best_season` | Open-Meteo forecast + climate | No | — |
| Geocoding any place | (internal) `geocode` | Open-Meteo geocoding → Nominatim fallback | No | Nominatim: 1 req/s, needs a User-Agent |
| Food points, restaurants, cafés, markets | `find_places(kind=food/cafe/market/…)` | OpenStreetMap via Overpass | No | Data quality varies by city; no ratings |
| Stays: hotels, homestays, hostels, guesthouses | `find_stays` | OSM (types + location) → RapidAPI Booking/Agoda for prices | OSM no; prices need RapidAPI key | Live prices only within the RapidAPI free quota |
| What to explore, hidden gems, local guide | `city_guide`, `hidden_gems` | Wikivoyage (See/Do/Eat/Stay safe sections) + OSM viewpoints/attractions | No | CC BY-SA attribution required |
| Safety check & standards | `safety_check` | Wikivoyage "Stay safe" + OSM nearest police/hospitals + national emergency numbers | No | Advisory text, not live crime data |
| Road routes & local travel time | `plan_route` | OSRM | No | Public demo server: driving profile, fair use only |
| City bus routes | `bus_routes` | OSM bus route relations (Overpass) | No | City buses only where mapped. **No free intercity bus API exists** (redBus has none) → deep links |
| Trains between stations | `trains_between` | Offline timetable built from open data → RapidAPI IRCTC fallback | Fallback needs key | — |
| Live train status, seat availability | `train_live_status`, `seat_availability` | RailRadar | Free key (~1,000 calls/month) | Cache 60 s / 15 min |
| PNR status | `pnr_status` | RapidAPI PNR API | Free key | Small quota |
| Flight status | `flight_status` | Aviationstack | Free key (small monthly quota) | Free plan has no live positions |
| Cheapest flights / routes | `cheapest_routes` | Fare bands (`flight_price_bands.json`) + compare train/flight/bus time & cost | No | **No free live-fare API for Indian domestic flights.** Show estimates clearly labelled, with deep links to book |
| 360° view of any city | `open_panorama`, `switch_view` | Curated scenes → Wikimedia Commons 360° → Panoramax → Mapillary | Mapillary token (free) | Coverage outside major sites is patchy; show an honest empty state |
| Itinerary planner | `plan_itinerary` | Gemini + tools above | Gemini key | — |
| Budget planner & split | `plan_budget`, `split_budget` | In-house (`cost_profiles.json`) | No | — |
| Book tickets by talking | `create_booking_draft` | In-house draft + deep links (IRCTC, airline, redBus) | No | **Issuing real tickets needs partner agreements** (IRCTC agent, airline/OTA API). Design the adapter now; plug in a partner later |

### 3.5 Provider layer rules

Every adapter in `backend/services/providers/`:

- `httpx.AsyncClient` with a hard timeout (8 s), a shared client per process
- TTL cache keyed by normalised arguments; TTL set by how fast the data changes
- Per-provider rate limiter (Nominatim 1/s, Overpass 2 concurrent)
- Returns typed results plus an `attribution` string
- Raises `ProviderUnavailable`; the tool layer tries the next provider in the chain, then answers honestly ("live status isn't available right now")
- Keys only from the server environment; never shipped to the browser

### 3.6 Booking by voice

1. User: "Kal subah Delhi se Jaipur ki train book karo."
2. Agent calls `trains_between` → reads two options aloud → user picks one.
3. `create_booking_draft` saves a draft (trip, passengers, fare estimate) in Supabase and returns a **handoff**: a prefilled deep link (IRCTC / airline / redBus) plus a summary card.
4. When a partner API is available, the same draft is sent to a `BookingProvider` adapter instead of a deep link. Nothing else changes.

### 3.7 Security

- Verify the Supabase JWT on every HTTP request and on the WebSocket (`token` query param) — replaces the placeholder in `services/auth.py`.
- WebSocket origin allow-list; per-user and per-IP rate limits on every endpoint that spends quota.
- Never log raw keys; never send keys to the client.

---

## 4. Build plan

| Phase | Scope | Done when |
|---|---|---|
| **0 ✅** | UI redesign; dead-code removal; this document | Merged |
| **1 ✅ (started)** | `services/providers/` for the keyless providers (Open-Meteo, Nominatim, Overpass, OSRM, Wikivoyage, Wikimedia Commons 360°) + `ToolResult` + guide endpoints under `/api/v2/guide` + tests | Endpoints answer for any Indian city; tests pass offline with mocked HTTP |
| 2 | Tool registry; route chat **and** both voice gateways through it; delete duplicated dispatch | One dispatcher; chat and voice show identical cards |
| 3 | Full-duplex voice: AudioWorklet mic streaming, browser VAD, early-audio buffer, transcription, session cap, origin check, barge-in | Talk-and-interrupt works; captions for both sides |
| 4 | Keyed providers: RailRadar, IRCTC/PNR, Aviationstack, RapidAPI stays — with caches and fallbacks | Each tool degrades gracefully when its quota is gone |
| 5 | Panorama for any city (resolver chain + equirectangular check), voice-driven view switching; Supabase JWT auth; booking drafts | "Show me Hampi in 360" works by voice |
| 6 | Frontend panels for new tools (weather, places, routes, safety, budget split), companion features | Every tool has a card in chat and voice |

### Environment variables

| Variable | Used by | Required |
|---|---|---|
| `GEMINI_API_KEY` | Chat + Live voice | Yes |
| `GROQ_API_KEY` | Text fallback | Optional |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Persistence | Yes |
| `RAILRADAR_API_KEY` | Live train status, seats | Phase 4 |
| `RAPIDAPI_KEY` | IRCTC, PNR, stays prices | Phase 4 |
| `AVIATIONSTACK_API_KEY` | Flight status | Phase 4 |
| `MAPILLARY_TOKEN` | 360° fallback | Phase 5 |
| `NOMINATIM_USER_AGENT` | Geocoding etiquette | Recommended |
