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

- Login is Clerk (email). `services/auth.py` verifies the Clerk session JWT (RS256, keys from the instance JWKS, derived from `CLERK_PUBLISHABLE_KEY`; no secret key needed) on every HTTP request (`Authorization: Bearer`) and on the WebSocket (first frame `{"type":"hello","token","device","thread"}`; never in the URL).
- WebSocket origin allow-list; per-user and per-IP rate limits on every endpoint that spends quota.
- Never log raw keys; never send keys to the client.

### 3.8 History, memory and the free trial

- `services/history.py` keeps every chat and voice session as a thread (`agent_threads`, `agent_messages` in Supabase; set up with `backend/db/setup_all.sql`, the whole schema, safe to re-run). If Supabase is missing or fails, it falls back to memory.
- Owner = Clerk user id when signed in, else `guest:<device id>` (random id the browser keeps). On sign-in, `POST /threads/claim` moves the device's guest threads into the account.
- Guests get `FREE_CHAT_SESSIONS` chats and `FREE_VOICE_SESSIONS` voice calls (default 2 + 2, counted on the server per device, and per IP at 3×), `FREE_CHAT_TURNS` turns per chat. After that `/chat` answers 401 `login_required` and the socket sends `login_required` and closes with 4401; the page shows the login prompt.
- Memory across sessions: for signed-in users, `recall()` adds their recent conversation titles to the agent's instructions for each new chat or call.
- API: `GET /threads`, `GET|PATCH|DELETE /threads/{id}`, `POST /threads/claim` under `/api/v2/agent`.

---

## 4. Build plan

| Phase | Scope | Status |
|---|---|---|
| **0** | UI redesign; dead-code removal; this document | ✅ |
| **1** | Keyless provider layer (`services/providers/`): Open-Meteo, Nominatim, Overpass, OSRM, Wikivoyage, Wikimedia Commons, safety brief | ✅ |
| **2** | One `ToolRegistry` (`services/tools/`) for chat **and** voice; Gemini function-calling chat agent at `/api/v2/agent/chat` with a model fallback chain | ✅ |
| **3** | Full-duplex voice at `/api/v2/agent/live`: AudioWorklet mic → PCM16 → server → Gemini Live; transcripts both ways; barge-in; tools answered server-side; language + voice choice; 10-min cap; origin check | ✅ |
| **4** | Keyed providers. Current keys fail: Aviationstack free plan rejects the endpoint, RapidAPI rail returns nothing. Tools now say so and show estimate bands + official booking links instead of sample data | ⚠️ needs working keys |
| **5** | Immersive view for any place (verified 360 → Mapillary → Commons 360 → Commons wide panorama → photo); voice view control; India knowledge graph + city explorer | ✅ |
| 6 | Auth (Supabase JWT on the backend), saved trips, PDF export in the new chat, live train status/PNR | Next |

### 4.1 Immersive views — honest by design

The old `data/panorama_scenes.json` (113 "curated" scenes) pointed at Commons files that do not exist:
**only 2 of 113 resolve, and neither is a real 360°.** It is no longer used for imagery.
`providers/panorama.find_view()` returns a `kind` so nobody calls a flat photo a 360°:

| kind | Source | Shown as |
|---|---|---|
| `360` | `data/panoramas_verified.json` (built by `scripts/build_panorama_index.py`), Mapillary (with `MAPILLARY_TOKEN`), Commons search with a strict 2:1 + "360" check | full sphere |
| `panorama` | Commons geotagged wide photos (ratio ≥ 2.1) near the place | pannable partial panorama, never wrapped past 300° |
| `photo` | Wikipedia landmark lead photos; Commons geotagged landscape photos | pannable photo (zooms in a little when asked to turn and the photo already fits) |

**One merged list, not one source.** `find_view` merges every source into up to 12 viewpoints, true 360s
first: tour stops → verified 360 → Mapillary → Commons 360s (geotagged ≤ 12 km or named after the place,
off-topic titles such as dance, college, Unsplash dropped) → **a real photo of each named sight** from
Wikipedia (`wikiplaces.search_landmarks` / `landmarks_near`: lead image at 2048 px, free licence, with the
page's description and first sentences) → Commons wide/landscape photos only to fill a short list.
- Places the geocoder doesn't know ("Rohtas Sasaram") are placed by the Wikipedia page that names them, and
  a geocoder namesake more than 40 km from that page is corrected.
- A whole state ("Kerala") is never text-searched on Commons: it gets its curated tours and its best-known
  destinations (hill stations, backwaters, forts…) by page views.
- Every viewpoint carries `subject` and `about`. The viewer returns them in switch_view / control_view /
  look_around answers, so the guide can answer "is building ke baare mein batao" about the view on screen.
  Tool results carry `view_guide` (view, kind, about) for the model.

**Curated tours come first.** `data/vr_tours.json` (built by `scripts/import_vr_tours.py` from the SafarX
reference data) holds hand-verified equirectangular Commons images, several labelled viewpoints per site
("On the great plinth", "The charbagh, looking back at the great gate"), each with its licence credit, and a
short story (intro, history, visiting facts, things to look for). `providers/tours.py` matches a request by
name, region or a 2 km radius. Every scene, curated or not, carries `vantages[]`; Mapillary returns several
captures spread ≥60 m apart, labelled by distance and direction ("120 m north-east").

### 4.1a Voice ⇄ viewer round trip (learned from SafarX)

Moving the view is a request with a reply, not an event:

```
Gemini Live ── switch_view / control_view ──▶ live_gateway (BrowserLink)
     ▲                                              │ {"type":"view_command","id",...}
     │ tool response = what really happened         ▼
     └──────────── {"type":"view_result","id","result"} ◀── lib/viewControl ◀── Immersive360
```

Only the open viewer knows which viewpoint is showing, what others exist and whether a flat photo can turn
further, so its answer (`{switched, now, position, available}`, `{not_found, available}`, `{at_edge, note}`)
is what Nura speaks from; a 4 s timeout returns `unavailable`. `lib/viewControl.resolveView` matches the
request against view labels, then bare numbers, then next/previous/ordinals in English and Hinglish
("agla", "pichla", "teesra"). The model gets view names and the story, never image URLs (`compact` skips them).

### 4.2 India knowledge graph

`scripts/build_knowledge_graph.py` pulls from Wikidata (CC0) into `data/knowledge_graph.json`:
UNESCO sites, monuments, forts, palaces, temples, mosques, gurdwaras, churches, Buddhist sites, stepwells,
museums, beaches, islands, hill stations, mountains, passes, glaciers, treks, rivers, lakes, dams, waterfalls,
national parks, sanctuaries, gardens, caves, and railway stations with station codes. Each node has state,
district, coordinates, Hindi name, image and a popularity score (number of Wikipedia editions).
Edges (in-district, near, served-by-station) are computed at query time by `providers/knowledge.py`.

Tools on top: `discover_places` ("treks in Uttarakhand", "lakes near Udaipur") and `city_explorer`
(start at the main station or a landmark → top sights → cheapest way to each leg → visiting order → day cost).
Local fares are labelled estimates.

### 4.3 Voice tour flow

"Mujhe Kalpa dekhna hai" → `explore_place` (view + guide + weather + season + packing in one call) → Nura narrates
what is in view (from the tour story when there is one) and offers other viewpoints by name → "chalo, gardens
dikhao" → `switch_view`; "thoda left dikhao" → `control_view`; both confirmed by the browser → she weaves in season, packing, food,
hidden gems, asks "akele ya group mein?", "kahan se nikloge?" → `plan_route` / `search_trains` / booking links.

### 4.4 Street walk and the guide's eyes

- **Street level (free Street View).** `street_view(place)` returns Mapillary captures (CC BY-SA). With
  `VITE_MAPILLARY_TOKEN` set, `Immersive360` swaps Pannellum for `StreetViewer` (mapillary-js from CDN), so the
  user can drag and click along the road, and "aage chalo" / "peeche" → `control_view forward|back` walks
  (`moveDir(StepForward/Next)`), confirmed by the browser like every other view move.
- **Nura sees what is on screen.** On every new view or street position the page sends
  `{"type":"view_context", image_url | mapillary_id, label, lat, lon, heading}`. The gateway fetches the image
  itself (https only, hosts `upload.wikimedia.org`, `*.fbcdn.net`, `*.mapillary.com`; ≤3 MB; no redirects;
  at most one every 2.5 s; same view never twice) and streams it to Gemini Live as a JPEG frame. The persona
  only lets her describe what is visible in that frame.
- **look_around.** The browser answers with position + heading; the gateway adds `surroundings()` (OSM within
  500 m) so she can say "the ghat is 120 m ahead, a lassi shop on your left".

### 4.5 Trip planner, PDF, interpreter, SOS

- `plan_itinerary(destination, days, budget_inr, travellers, group_type, start_date, pace, interests)` adds a
  `trip` summary (dates, solo/couple/friends/family, per-person) and a `budget` split. `SHOW_ITINERARY` opens
  `ItineraryPlan` full screen (voice and chat); "Download PDF" prints a print-styled copy through the browser,
  so every Indian script renders. The model can press it (`export_itinerary_pdf`, answered by the page).
- `phrasebook(language, situation)` → tap-to-hear card (`speechSynthesis`, BCP-47 tag from the tool).
- Interpreter mode: the voice page reconnects with `?interpret=<code>`; `voice_system_prompt` adds
  two-way interpreting between the traveller's language and the local's.
- `emergency_sos` opens the SOS sheet at once (112, share live location, helplines).
- Voice layout: the orb sits in the bottom-right corner whenever a session or view is open; captions in one
  bar; one column of cards holding only the latest question's results (max two).

### 4.6 On-the-ground tools (`services/tools/trip_tools.py`)

| Tool | What it does | Card / page |
|---|---|---|
| `walk_to(place, from_place?, city?)` | Mapillary captures sampled every ~150 m on the line to a landmark (≤3 km, `panorama.walk_path`). In live voice the gateway starts from the open street view (`look_around`), then sends a `walk_to` view command; the street viewer steps through the captures and Nura sees each frame. | stage |
| `guided_tour(place)` | Ordered stops (viewpoints + story notes + nearby places). Chat autoplays every 18 s; in voice Nura narrates and calls `switch_view("next")`. | stage |
| `visit_timing(place, city?, date?)` | Time-of-day advice by kind of place, sunrise/sunset + elevation (Open-Meteo), OSM opening hours, best/hot/wet months, festival crowds. | `SHOW_TIMING` |
| `book_cab(pickup, drop, city?)` | Place-level geocoding (`geo.geocode_poi`: Photon, then Nominatim, kept within 60 km of the city), OSRM road route, fare bands per ride type, Uber/Ola deep links with pickup and drop prefilled, Rapido/Namma Yatri app links, Google Maps directions. Nothing is booked. | `SHOW_CAB` |
| `bus_routes(place, to?, city?)` | OSM route relations near A (and B for direct buses), nearest stops, simplified route lines. Not live. | `SHOW_BUS_ROUTES` (map) |
| `show_map(place, layers)` | OSM pins for sights, food, stays, temples, ATMs, hospitals, police, bus stops, metro. | `SHOW_MAP` |
| `local_culture(place, month?, focus?)` | `data/culture.json` (36 states/UTs: festivals with months, dishes veg/non-veg, dance/music/crafts) + Wikivoyage "Do". | `SHOW_CULTURE` |
| `trip_checklist(destination, …)` | Rules: permits (ILP states, Char Dham, Amarnath, Rohtang…), altitude from elevation, packing from monthly climate, money, apps, before-you-leave. Ticks saved in `localStorage`. | `SHOW_CHECKLIST` |
| `trip_alerts(place?, date?, train_number?, flight_number?)` | Severe weather on the trip days (16-day forecast), train live status (irctc1 `liveTrainStatus`), flight status (aviationstack), festival crowds. | `SHOW_ALERTS` |
| `open_document(query)` | Answered by the page: finds a file in the vault by name/category and opens `/vault?open=<id>`. | `/vault` |

**Trains** (`services/irctc.py` + `services/tools/rail_tools.py`, RapidAPI "IRCTC" by IRCTCAPI, Basic plan):
`train_live_status`, `pnr_status`, `train_schedule` (V2 → V1), `seat_availability` (V2 → V1), `train_fare`
(V2 → V1), `station_trains` (live station for the next hours, or trains by station), `find_train`, `find_station`.
Each tool makes as few calls as possible and answers are cached (static data for days, live data for 2–10
minutes) because the plan has a quota. Station names resolve through `data/stations.json` first (no call).
The PNR is never logged or spoken back. Cards: `SHOW_TRAIN_STATUS`, `SHOW_PNR`, `SHOW_SCHEDULE`, `SHOW_SEATS`,
`SHOW_FARE`, `SHOW_STATION_BOARD`, `SHOW_RAIL_LOOKUP`.

The live map (`components/results/MiniMap.jsx`) loads Leaflet from the CDN and uses OSM tiles; "My location"
uses `watchPosition` in the browser only.

**Document vault** (`/vault`, `lib/vault.js`): files are encrypted in the browser with AES-GCM-256 under a key
derived from the user's passcode (PBKDF2-SHA256, 250k iterations) and stored in IndexedDB. Nothing is
uploaded; names and categories stay readable so the voice guide can find "my train ticket"; a forgotten
passcode means wiping the vault. Cross-device sync (Supabase Storage with client-side encryption) is a
possible next step.

### Environment variables

| Variable | Used by | Required |
|---|---|---|
| `GEMINI_API_KEY` | Chat + Live voice | Yes |
| `GEMINI_CHAT_MODEL` | Chat agent (default `gemini-3-flash-preview`, falls back to lite models) | Optional |
| `GEMINI_LIVE_MODEL` | Live voice (default `gemini-3.1-flash-live-preview`) | Optional |
| `GEMINI_LIVE_VOICE` | Default voice (`Aoede`) | Optional |
| `GEMINI_TEXT_MODEL` | Older services (itinerary, RAG) — default `gemini-flash-lite-latest` | Optional |
| `LIVE_SESSION_LIMIT_S` | Voice session cap (600) | Optional |
| `ALLOWED_ORIGINS` | CORS + voice socket origin check | Yes in production |
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | Persistence | Yes |
| `MAPILLARY_TOKEN` | Street-level 360° for any road in India (free account) | Recommended |
| `VITE_MAPILLARY_TOKEN` (frontend) | Walkable street viewer in the browser (Mapillary *client* token) | Recommended |
| `RAPIDAPI_KEY` | Trains and live running status (subscribe to the "IRCTC" API, irctc1, free Basic plan) | For live trains |
| `RAPIDAPI_RAIL_PROVIDERS` | Order of train providers (default `irctc1,indian-railway1`) | Optional |
| `AVIATIONSTACK_API_KEY` | Flight schedules (free plan does not cover this endpoint) | For live flights |
| `GROQ_API_KEY` | Text fallback — current key is rejected (401) | Optional |
| `NOMINATIM_USER_AGENT` | Geocoding etiquette | Recommended |
