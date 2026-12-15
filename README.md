<div align="center">

<img src="https://readme-typing-svg.demolab.com?font=Plus+Jakarta+Sans&weight=700&size=40&pause=1000&color=1F3D2B&center=true&vCenter=true&width=760&lines=Safar+%E2%80%94+Plan+Through+Us;Your+voice-first+travel+co-pilot+for+India;Hindi+%C2%B7+Hinglish+%C2%B7+English" alt="Safar — Plan Through Us" />

<p>
  <strong>An AI travel agent that understands you in Hindi, Hinglish or English, talks back in real time,<br/>
  searches real flights, trains and stays, builds a budget-optimised day-by-day plan,<br/>
  and keeps helping on the road: 360° tours, local maps, checklists, safety and a travel diary.</strong>
</p>

<p>
  <img src="https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" />
  <img src="https://img.shields.io/badge/Vite_5-646CFF?style=for-the-badge&logo=vite&logoColor=FFD62E" />
  <img src="https://img.shields.io/badge/Tailwind-0F172A?style=for-the-badge&logo=tailwind-css&logoColor=38BDF8" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" />
  <img src="https://img.shields.io/badge/Python_3.11-1E293B?style=for-the-badge&logo=python&logoColor=3B82F6" />
  <img src="https://img.shields.io/badge/Gemini_+_Live-4285F4?style=for-the-badge&logo=google&logoColor=white" />
  <img src="https://img.shields.io/badge/Groq-F55036?style=for-the-badge&logo=groq&logoColor=white" />
  <img src="https://img.shields.io/badge/Supabase-1C1C1C?style=for-the-badge&logo=supabase&logoColor=3ECF8E" />
  <img src="https://img.shields.io/badge/Clerk-6C47FF?style=for-the-badge&logo=clerk&logoColor=white" />
  <img src="https://img.shields.io/badge/Render-46E3B7?style=for-the-badge&logo=render&logoColor=black" />
  <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" />
</p>

<p>
  <a href="#-what-is-safar">Overview</a> ·
  <a href="#-system-architecture">Architecture</a> ·
  <a href="#-how-a-request-flows">Workflows</a> ·
  <a href="#-features">Features</a> ·
  <a href="#-data--storage">Data</a> ·
  <a href="#-api-reference">API</a> ·
  <a href="#-getting-started">Setup</a> ·
  <a href="#-deployment">Deploy</a>
</p>

</div>

---

## Contents

1. [What is Safar](#-what-is-safar)
2. [Feature map](#-feature-map)
3. [System architecture](#-system-architecture)
4. [How a request flows](#-how-a-request-flows)
   - [Safar agent: chat and live voice (tool calling)](#a-safar-agent--chat-and-live-voice)
   - [Live voice, frame by frame](#b-live-voice-frame-by-frame)
   - [Trip planning pipeline (specialist agents)](#c-trip-planning-pipeline--specialist-agents)
   - [Trip state machine](#d-trip-state-machine)
   - [Incremental replanning](#e-incremental-replanning)
5. [The tool registry](#-the-tool-registry)
6. [Frontend: site map and pages](#-frontend-site-map-and-pages)
7. [Features in depth](#-features)
8. [Data & storage](#-data--storage)
9. [API reference](#-api-reference)
10. [External services](#-external-services)
11. [Getting started](#-getting-started)
12. [Testing](#-testing)
13. [Deployment](#-deployment)
14. [Repository structure](#-repository-structure)
15. [Security & privacy](#-security--privacy)

---

## 🧭 What is Safar

**Plan Through Us** is the product; **Safar** is the agent inside it. Safar is not a search box and not a scripted chatbot. It is a voice-first co-pilot that:

- **Listens and speaks in real time** (Gemini Live, full duplex, barge-in supported), in Hindi, Hinglish or English.
- **Calls 50 real tools** on its own: weather, trains, PNR, flights, stays, routes, places, 360° views, safety, checklists, the document vault and more.
- **Plans whole trips** through a pipeline of specialist agents (travel, hotels, activities, expenses, budget optimiser, itinerary) sharing a single wallet.
- **Stays useful after booking**: a packing checklist, a document vault, live train and flight status, safety & SOS, and a travel diary (Safarnama).

> **"मुझे अक्टूबर में पाँच दिन केरल जाना है ₹30,000 में"**
> → Safar asks only what's missing, finds trains and stays, ranks 3 plans inside the budget, writes a day-by-day itinerary and reads it back in Hindi.

**Design principles**

| Principle | What it means in the code |
|---|---|
| **Real data only** | Every answer comes from a live API or a curated, cited dataset. No mock data in production flows. |
| **One shared wallet** | Agents return candidates; the optimiser splits one budget across them; nothing is booked until the user picks a plan. |
| **Clean responsibilities** | Each agent and tool has one job and never does another's. |
| **Durable state** | Trips, threads, bookings, gems, diaries and memory live in Supabase and resume across sessions and devices. |
| **Incremental replanning** | "Change the hotel" reruns the hotel agent and optimiser only, never the flight search. |
| **Keys stay on the server** | The browser talks only to our backend; third-party keys never reach the client bundle. |

---

## 🗺 Feature map

```mermaid
mindmap
  root((Safar))
    Talk
      Live voice agent
        Gemini Live · barge-in
        Hindi · Hinglish · English
      Chat agent
        Tool calling · cards
        Threads saved per user
    Plan
      Plan a trip page
      Specialist agent pipeline
        Travel · Hotels · Activities
        Expenses · Budget optimiser
        Itinerary
      Booking + revalidation
    Explore
      Things to do
        States · Destinations · Attractions
      Hidden gems
        Share a gem
      Destinations
      360° tours
        VR tours · Street view · Orbital
      Local insights map
    Travel smart
      Trip checklist
      Safety & SOS
      IRCTC · PNR · live train
      Document vault
      Safarnama diary
```

---

## 🏗 System architecture

```mermaid
flowchart TB
    subgraph Client["🖥️ Browser — React 18 + Vite + Tailwind (Vercel)"]
        direction LR
        UI["Pages & cards<br/>Landing · Chat · Voice · Plan a trip<br/>Explore · 360° · Local insights · Checklist<br/>Safety · Gems · Safarnama · Vault"]
        Mic["🎙️ Mic / speaker<br/>AudioWorklet PCM16"]
        Viewers["Pannellum 360° · Leaflet maps<br/>Google street / satellite embeds"]
    end

    subgraph Backend["⚙️ FastAPI backend (Render · Singapore)"]
        direction TB
        Routers["Routers<br/>/api/v2/agent · /api/v2/guide · /api/v2/gems<br/>/api/v2/safety · /api/v2/diary · /api/v2/live<br/>/chat · /trips · /bookings · /api/v1/*"]
        Agent["🧠 Safar agent<br/>chat_agent.py (Gemini function calling)<br/>live_gateway.py (Gemini Live proxy)"]
        Registry["🧰 Tool registry<br/>50 tools · one schema for chat, voice and HTTP"]
        Pipeline["🧩 Trip pipeline<br/>Orchestrator → Travel · Hotel · Activity<br/>→ Expense → Optimizer → Itinerary"]
        Services["Services<br/>RAG · weather · rail/IRCTC · panorama · gems<br/>safety · diary · companion · booking · memory · LLM cache"]
        Data[("📦 Curated data<br/>destinations · activities · cost profiles<br/>hidden gems · VR tours · stations · culture<br/>knowledge chunks + embeddings")]
    end

    subgraph Store["🗄️ Supabase (Postgres + Storage)"]
        DB[("users · trips · plans · bookings<br/>agent_threads · agent_messages<br/>hidden_gems · safety_reviews · travel_diaries<br/>trip_checklists · trip_documents · memory")]
    end

    subgraph APIs["🌐 External services"]
        direction LR
        LLM["Gemini · Gemini Live · Groq"]
        Travel["Aviationstack · OpenSky<br/>Indian Rail / IRCTC (RapidAPI)"]
        Geo["OpenTripMap · OSM Overpass · OSRM<br/>Photon · Nominatim · Geoapify"]
        Know["Wikipedia · Wikivoyage · Wikimedia Commons<br/>Tavily · Open-Meteo"]
        Media["Cloudinary · Razorpay · Clerk"]
    end

    UI -- "HTTPS JSON / SSE" --> Routers
    Mic -- "WebSocket audio" --> Routers
    Viewers -. "keyless public embeds & tiles" .-> Geo
    Routers --> Agent
    Routers --> Pipeline
    Agent --> Registry
    Registry --> Services
    Pipeline --> Services
    Services --> Data
    Services --> APIs
    Agent --> LLM
    Pipeline --> LLM
    Routers --> DB
    Services --> DB
    UI -- "Clerk session" --> Media
```

**Layers at a glance**

| Layer | Tech | Responsibility |
|---|---|---|
| Client | React 18, Vite 5, Tailwind, framer-motion, Clerk React, Pannellum, Leaflet | Pages, cards, voice capture/playback, 360° viewer, maps. Works for guests (device id) and signed-in users. |
| API | FastAPI, uvicorn, httpx, Pydantic v2 | Routing, auth (Clerk JWT via JWKS), guest quotas, SSE and WebSocket streaming. |
| Agent | `google-genai` function calling + Gemini Live | Decides which tools to call, streams tool steps and UI cards, speaks the answer. |
| Tools | `services/tools/registry.py` | One declaration per tool, exposed to chat, voice and `POST /api/v2/guide/tools/{name}`. |
| Pipeline | `agents/*` | Parallel specialist agents that build and rank whole-trip plans. |
| Storage | Supabase Postgres + Storage, Cloudinary | Durable trips, threads, gems, diaries, documents. |

---

## 🔄 How a request flows

### A. Safar agent — chat and live voice

Both chat and voice use the **same tool registry**, so anything you can ask by typing you can ask by talking.

```mermaid
sequenceDiagram
    autonumber
    actor U as Traveller
    participant FE as React app
    participant API as FastAPI /api/v2/agent
    participant AG as Safar agent (Gemini)
    participant TR as Tool registry
    participant EX as Live APIs / curated data
    participant DB as Supabase

    U->>FE: "Kal Varanasi ka mausam kaisa hoga?"
    FE->>API: POST /chat {message, thread, token | device}
    API->>DB: load thread history, check guest quota
    API->>AG: system persona + history + 50 tool schemas
    AG-->>API: function_call get_weather(place="Varanasi")
    API-->>FE: SSE tool_step "Checking the weather" (running)
    API->>TR: run get_weather
    TR->>EX: Open-Meteo forecast
    EX-->>TR: data
    TR-->>API: {data, speak, ui_event, attribution}
    API-->>FE: SSE tool_result → renders WeatherCard
    API->>AG: compacted tool result (no geometry / image URLs)
    AG-->>API: final answer text (Hinglish)
    API-->>FE: SSE message
    API->>DB: save user + agent messages to the thread
```

- Up to **5 tool rounds** per turn; history capped at 20 messages.
- Gemini models fall through a chain (`gemini-3-flash-preview` → flash-lite variants) to survive free-tier rate limits.
- Tool payloads are **compacted** before going back to the model (geometry, image URLs and scenes are dropped), keeping tokens low.
- Repeat LLM calls are cached (`services/llm_cache.py`).

### B. Live voice, frame by frame

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser (AudioWorklet)
    participant S as live_gateway.py
    participant G as Gemini Live
    participant T as Tool registry

    B->>S: WS /api/v2/agent/live · hello {token | device, thread}
    S-->>B: session {thread, signed_in, free}
    S->>G: connect (persona, voice, tool declarations)
    S-->>B: ready
    loop while talking
        B->>S: audio (PCM16 mono 16 kHz, base64)
        S->>G: realtime input
        G-->>S: transcripts + audio (PCM16 24 kHz)
        S-->>B: user_text / agent_text / audio
        opt Safar calls a tool
            G-->>S: tool_call
            S-->>B: tool_step (running)
            S->>T: run tool
            T-->>S: result
            S-->>B: tool_result → card on screen
            S->>G: tool_response
        end
        opt 360° viewer is open
            S-->>B: view_command (turn, zoom, next viewpoint)
            B-->>S: view_result
            B->>S: view_context (what's on screen)
        end
        B->>S: (user speaks over Safar)
        S-->>B: interrupted → stop playback
    end
    B->>S: stop
    S-->>B: closed
```

- The Gemini key never reaches the browser: the backend is a full-duplex proxy.
- Guests get `FREE_VOICE_SESSIONS` calls before `login_required` (socket closes with 4401).
- **Fallback voice path** (`/api/voice/ws/{session}`): Groq Whisper for speech-to-text and Edge TTS (`/api/voice/tts`) for replies.

### C. Trip planning pipeline — specialist agents

Used by the planning chat (`POST /chat`, Server-Sent Events) and the **Plan a trip** page.

```mermaid
flowchart TD
    In["💬 / 🎙️ Request<br/>'Goa 4 din, 2 log, 25k'"] --> NLU

    subgraph O["🧠 Orchestrator"]
        NLU["NLU (Gemini / Groq JSON)<br/>intent · slots · Hinglish"] --> CL{Anything<br/>missing?}
        CL -- yes --> Ask["Clarifying question"]
        CL -- no --> ST["State updater<br/>trip_requirements"]
        MEM["Trip memory<br/>(Supabase)"] --> NLU
    end

    Ask -.-> In
    ST --> DEST{Destination<br/>fixed?}
    DEST -- no --> DA["🗺️ Destination agent<br/>scorer · season · novelty bonus<br/>LLM explanation"]
    DA --> Cards["destination_cards"]
    Cards -.-> In
    DEST -- yes --> Par

    subgraph Par["⚡ In parallel"]
        TA["✈️🚆 Travel agent<br/>Aviationstack flights<br/>Indian Rail trains"]
        HA["🏨 Hotel agent<br/>OpenTripMap → OSM Overpass"]
        AA["🧗 Activity agent<br/>season-aware catalog"]
        W["🌤️ Weather<br/>Open-Meteo"]
    end

    Par --> EXP["💸 Expense estimator<br/>food + local transport profiles"]
    EXP --> OPT["⚖️ Budget optimiser<br/>one wallet · 3–5 ranked plans<br/>price · sustainability · crowd score"]
    OPT --> Plans["plans (SSE)"]
    Plans --> Pick{User picks<br/>a plan}
    Pick --> IT["📅 Itinerary generator<br/>day-by-day JSON · PDF export"]
    Pick --> BK["💳 Booking service<br/>revalidate price → Razorpay → confirm"]
    BK --> CMP["🎒 Companion<br/>checklist · vault · flight/train status"]
```

SSE events the frontend listens to: `tool_step`, `state_sync`, `nlu`, `destination_cards`, `agent_candidates`, `plans`, `itinerary`, `message`, `error`.

### D. Trip state machine

```mermaid
stateDiagram-v2
    [*] --> planning : new trip request
    planning --> planning : clarifying questions
    planning --> review : candidates fetched and ranked
    review --> review : change hotel / transport / activity / budget
    review --> selected_for_booking : user selects a plan
    selected_for_booking --> review : price moved > ₹200 or sold out
    selected_for_booking --> booked : payment confirmed
    booked --> [*] : companion takes over
```

### E. Incremental replanning

```mermaid
flowchart LR
    U["User says…"] --> R{What changed?}
    R -->|"Hotel change karo"| H["Hotel agent → Optimiser"]
    R -->|"Doosri flight dikhao"| F["Travel agent (flights) → Optimiser"]
    R -->|"Train se jaana hai"| T["Travel agent (trains) → Optimiser"]
    R -->|"Budget 45k kar do"| B["Optimiser only"]
    R -->|"Kuch aur activities"| A["Activity agent → Optimiser"]
    R -->|"Destination badlo"| ALL["All agents → Estimator → Optimiser"]
```

Cached candidates are reused, so a hotel change never re-calls the flight API (`services/replan_service.py`).

---

## 🧰 The tool registry

Every tool is declared once with `@registry.tool(...)` and returns the same envelope:

```json
{ "data": {...}, "speak": "short line Safar can say", "ui_event": "weather_card", "attribution": ["Open-Meteo"] }
```

```mermaid
flowchart LR
    D["@registry.tool<br/>name · description · params"] --> R[(Registry)]
    R --> C["Chat agent<br/>Gemini function calling"]
    R --> V["Live voice<br/>Gemini Live tools"]
    R --> H["HTTP<br/>POST /api/v2/guide/tools/{name}"]
    C & V & H --> E["{data, speak, ui_event, attribution}"]
    E --> Card["Frontend card<br/>(ResultCards.jsx)"]
```

| Group | Tools |
|---|---|
| **Trip planning** (`trip_tools`, `travel_tools`) | `search_flights`, `search_trains`, `find_stays`, `split_budget`, `plan_itinerary`, `prepare_booking`, `export_itinerary_pdf`, `best_season`, `visit_timing` |
| **Indian Railways** (`rail_tools`) | `pnr_status`, `train_live_status`, `train_schedule`, `seat_availability`, `train_fare`, `station_trains`, `find_train`, `find_station` |
| **Places & guides** (`guide_tools`, `explore_tools`) | `get_weather`, `find_places`, `discover_places`, `city_guide`, `city_explorer`, `local_culture`, `phrasebook`, `find_experiences`, `place_reviews`, `explore_place`, `show_map` |
| **Getting around** | `plan_route`, `walk_to`, `bus_routes`, `book_cab` |
| **360° & views** (`live_tools`) | `show_panorama`, `guided_tour`, `street_view`, `look_around`, `switch_view`, `control_view` |
| **Hidden gems** (`gem_tools`) | `hidden_gems`, `hidden_gem_details`, `browse_hidden_gems` |
| **Safety & diary** (`safety_diary_tools`) | `safety_check`, `community_safety`, `share_safety_review`, `emergency_sos`, `travel_diary` |
| **Companion** (`companion_tools`) | `trip_checklist`, `trip_alerts`, `open_document` |

`GET /api/v2/guide/tools` lists every tool with its schema.

---

## 🖥 Frontend: site map and pages

```mermaid
flowchart TB
    L["/ Landing"] --> NAV{{"Navbar: inline links + More ▾"}}
    NAV --> PLAN["Plan"]
    NAV --> EXP["Explore"]
    NAV --> SMART["Travel smart"]
    NAV --> TALK["Talk to Safar"]

    PLAN --> P1["/plan-trip"]
    PLAN --> P2["/itinerary"]
    TALK --> T1["/chat"]
    TALK --> T2["/voice · /voice-agent"]

    EXP --> E1["/things-to-do<br/>/state/:state · /:dest · /:dest/:attraction<br/>/interest/:key · /saved"]
    EXP --> E2["/destinations"]
    EXP --> E3["/hidden-gems<br/>/:slug · /share"]
    EXP --> E4["/360<br/>VR tours · Street · Orbital"]
    EXP --> E5["/360-guide"]
    EXP --> E6["/local-insights"]

    SMART --> S1["/checklist"]
    SMART --> S2["/safety"]
    SMART --> S3["/vault"]
    SMART --> S4["/safarnama · /safarnama/:id"]
    L --> AU["/auth (Clerk)"]
    L --> F["/features"]
```

| Route | Page | What it does |
|---|---|---|
| `/` | `LandingPage` | Hero, feature tour, entry points to chat/voice/plan. |
| `/chat` | `ChatPage` | Safar chat with tool steps and live cards; threads saved per user/device. |
| `/voice`, `/voice-agent` | `VoicePage`, `VoiceAgentPage` | Real-time voice with Safar; 360° viewer it can steer by voice. |
| `/plan-trip` | `PlanTripPage` | Form-driven trip planner on top of the specialist pipeline. |
| `/itinerary` | `ItineraryPage` | Day-by-day plan, PDF export. |
| `/things-to-do/…` | `explore/*` | States, destinations, attractions, interests, saved list. |
| `/destinations` | `DestinationsPage` | All curated destinations with season and crowd info. |
| `/hidden-gems/…` | `gems/*` | Community-shared lesser-known places; share your own. |
| `/360` | `Tours360Page` | 31 hand-verified VR tours (108 viewpoints) with search, street view and orbital view. |
| `/360-guide` | `GuidePage` | Voice-guided 360° tours. |
| `/local-insights` | `LocalInsightsPage` | Dark map: nearby places by category, multi-stop routes. |
| `/checklist` | `ChecklistPage` | Rule-based packing checklist with weights and live trip notes. |
| `/safety` | `SafetyPage` | Emergency numbers, safety brief, community reviews, SOS. |
| `/safarnama` | `SafarnamaPage` | AI-written travel diary from your photos and notes. |
| `/vault` | `VaultPage` | Tickets and IDs, stored per trip. |

---

## ✨ Features

<details open>
<summary><b>🎙️ Live voice agent</b></summary>

- Full-duplex Gemini Live with interruption ("barge-in"), live transcripts of both sides.
- Persona and rules in `services/agent/persona.py`: speaks Hinglish naturally, cites sources, never invents numbers.
- Can open and steer the 360° viewer ("aur left dikhao", "next viewpoint"), with `view_context` so it sees what's on screen.
- Fallback: Groq Whisper ASR + Edge TTS.
</details>

<details open>
<summary><b>🧩 Trip planning agents</b></summary>

| Agent | File | Source |
|---|---|---|
| Orchestrator / NLU | `agents/orchestrator.py`, `services/conversation/*` | Gemini / Groq JSON mode |
| Destination agent | `routers/destination_agent.py`, `services/destination_*` | `destinations.json`, season + novelty scoring, LLM explanations |
| Travel agent | `agents/travel.py` | Aviationstack (flights), Indian Rail via RapidAPI (trains), OpenSky |
| Hotel agent | `agents/hotel_agent.py` | OpenTripMap → OSM Overpass fallback, cached geocoding |
| Activity agent | `agents/activity_agent.py` | Curated, season-aware `activities.json` |
| Expense estimator | `agents/expense.py` | `cost_profiles.json`, `destination_cost_profiles.json` |
| Budget optimiser | `agents/budget_optimizer.py` | One wallet; price, sustainability (stay type, activity type) and crowd score (peak months) |
| Itinerary generator | `agents/itinerary.py` | Gemini, day-by-day JSON, `pdf_service.py` export |
| Booking | `services/booking_service.py` | Revalidate → Razorpay checkout (test mode when keys are absent) |
</details>

<details open>
<summary><b>🌐 360° tours — how "Enter VR" finds a real sphere</b></summary>

```mermaid
flowchart TD
    P["Place picked in street view"] --> A{"Curated tour<br/>within 4 km?"}
    A -- yes --> T["Open the tour<br/>(auto-advances every 16 s)"]
    A -- no --> B{"Commons 2:1 sphere<br/>within 10 km?"}
    B -- yes --> S["Open the 360° (4096 px)"]
    B -- no --> C{"Commons sphere named<br/>after the place?"}
    C -- yes --> S
    C -- no --> D{"Nearest curated tour<br/>within 60 km?"}
    D -- yes --> N["Open it, labelled<br/>'Nearest 360° tour · X km away'"]
    D -- no --> F["Wikipedia lead photo,<br/>clearly labelled 'Photo'"]
```

- **VR tours**: 31 tours / 108 viewpoints from Wikimedia Commons, bundled with the site (`frontend/src/data/vrTours.json`), so the page works even when the API is asleep. Search by name, region or alias; no match offers "Walk the streets of X".
- **Street view**: full-screen keyless Google embed with our own top bar.
- **Orbital view**: live satellite embed plus a jump to Google Earth 3D.
- Compass loader with real download progress; every image credited.
</details>

<details>
<summary><b>🗺️ Local insights</b></summary>

- Leaflet dark map; 12 Overpass categories (food, ATMs, hospitals, fuel, temples…), mirrored endpoints, rate-limited.
- Layers from `GET /api/v2/guide/map-points`: hidden gems, VR tours and curated destinations (187 points), clustered.
- Multi-stop routes with OSRM (reorder stops, step-by-step text, open in Google Maps).
</details>

<details>
<summary><b>🎒 Trip checklist</b></summary>

- Rules engine (`frontend/src/lib/checklist.js`): base → trip type → terrain (altitude, beach, desert…) → season → travellers, deduplicated.
- Pulls live "before you go" notes from the `trip_checklist` tool (elevation, month, state).
- Priorities, quantities, weights (total kg), search, templates, WhatsApp copy, print/PDF, "store in vault".
</details>

<details>
<summary><b>💎 Hidden gems · 🛡️ Safety · 📖 Safarnama · 🔐 Vault · 🚆 IRCTC</b></summary>

- **Hidden gems**: 135 curated plus community-shared places; helpful votes, reports, photos through the backend.
- **Safety & SOS**: national and state emergency numbers, a destination safety brief, community safety reviews.
- **Safarnama**: upload photos and notes; Safar composes a shareable diary (`/api/v2/diary`).
- **Vault**: trip documents (tickets, IDs) with chunked text for Q&A (`trip_documents`, `trip_document_chunks`).
- **Rail**: PNR, live running status, schedules, seat availability and fares, all as voice/chat tools.
</details>

<details>
<summary><b>📚 RAG knowledge layer</b></summary>

`knowledge_chunks.json` + `embeddings.npy` (sentence-transformers) for grounded destination Q&A; Tavily web search when the corpus has no answer; Wikivoyage / Wikipedia providers for city guides.
</details>

---

## 🗄 Data & storage

### Supabase (Postgres)

```mermaid
erDiagram
    users ||--o{ trips : owns
    users ||--o| user_trip_memory : remembers
    users ||--o{ agent_threads : chats
    agent_threads ||--o{ agent_messages : contains
    trips ||--o{ conversations : has
    trips ||--o| trip_requirements : "parsed into"
    trips ||--o{ trip_candidates : gathers
    trips ||--o{ trip_cost_estimates : estimates
    trips ||--o{ trip_plans : ranks
    trips ||--o| selected_plans : picks
    trips ||--o{ bookings : books
    trips ||--o{ trip_itineraries : schedules
    trips ||--o{ trip_checklists : packs
    trips ||--o{ trip_documents : stores
    trip_documents ||--o{ trip_document_chunks : "split into"
    users ||--o{ hidden_gems : shares
    users ||--o{ safety_reviews : writes
    users ||--o{ travel_diaries : keeps
```

The full schema is in [`backend/db/setup_all.sql`](backend/db/setup_all.sql) (and `full_schema.sql`).

### Curated data shipped with the backend (`backend/data/`)

| File | Contents |
|---|---|
| `destinations.json`, `destination_metadata.json` | ~65 Indian destinations: season months, peak months, footfall, tags |
| `activities.json` | Season-aware activity catalog |
| `cost_profiles.json`, `destination_cost_profiles.json`, `flight_price_bands.json` | Food, local transport and fare bands |
| `hidden_gems.json`, `community_gems_seed.json`, `safarx_gems.json` | Hidden gems with sources |
| `vr_tours.json`, `panorama_scenes.json`, `panoramas_verified.json` | Hand-verified 360° tours and scenes |
| `stations.json` | Indian railway stations |
| `culture.json` | Local culture and phrasebook data |
| `knowledge_chunks.json`, `chunk_ids.json`, `embeddings.npy` | RAG corpus and vectors |

---

## 📡 API reference

| Area | Method & path | Purpose |
|---|---|---|
| Health | `GET /health` | Liveness for Render |
| **Agent** | `POST /api/v2/agent/chat` | Chat with Safar (streamed tool steps, cards, answer) |
| | `WS /api/v2/agent/live` | Live voice (Gemini Live proxy) |
| | `GET/PATCH/DELETE /api/v2/agent/threads[/{id}]`, `POST /threads/claim` | Saved conversations; claim guest threads after sign-in |
| **Tools & guide** | `GET /api/v2/guide/tools` · `POST /api/v2/guide/tools/{name}` | List / run any registry tool over HTTP |
| | `GET /api/v2/guide/tours` · `GET /api/v2/guide/tours/{id}` | VR tour list / one tour scene |
| | `GET /api/v2/guide/map-points` | Gems + tours + destinations for the map |
| **Live places** | `GET /api/v2/live/status · /place · /experiences · /popular` | Live place details and experiences |
| **Gems** | `GET/POST /api/v2/gems`, `GET /api/v2/gems/{slug}`, `POST /{slug}/helpful · /report` | Hidden gems |
| **Safety** | `GET /api/v2/safety/numbers · /brief`, `GET/POST /reviews` | Safety & SOS |
| **Diary** | `POST /api/v2/diary/compose`, `POST /api/v2/diary`, `GET /mine`, `GET /{id}` | Safarnama |
| **Planning** | `POST /chat` (SSE), `POST /chat/upload` | Trip-planning pipeline |
| | `/trips`, `/bookings`, `/api/v1/{travel,hotels,activities,expenses,optimizer}` | Agents individually |
| | `/api/destination-agent/*`, itinerary routes | Destinations and itineraries |
| **Companion** | `GET /api/trips/{id}/checklist`, `PATCH …/items/{item}`, `GET/POST …/documents`, `GET …/flights/status` | Post-booking help |
| **Voice fallback** | `WS /api/voice/ws/{session}`, `GET /api/voice/tts` | Whisper ASR + Edge TTS |
| **360 (legacy)** | `/api/panorama/*` | Scene lookups |

Interactive docs: `http://localhost:8000/docs` when running locally.

---

## 🌐 External services

| Need | Service | Key? |
|---|---|---|
| Agent reasoning, chat, itinerary | Google Gemini (`google-genai`) | `GEMINI_API_KEY` |
| Live voice | Gemini Live | same key |
| Fast JSON NLU, Whisper ASR | Groq | `GROQ_API_KEY` |
| Voice fallback TTS | Edge TTS | none |
| Flights | Aviationstack · OpenSky | `AVIATIONSTACK_API_KEY` · none |
| Trains, PNR, live status | Indian Rail / IRCTC on RapidAPI | `RAPIDAPI_KEY` |
| Stays & POIs | OpenTripMap · OSM Overpass · Geoapify | `OPENTRIPMAP_API_KEY` · none · `GEOAPIFY_KEY` |
| Geocoding & routing | Photon · Nominatim · OSRM | none |
| Weather | Open-Meteo | none |
| Knowledge | Wikipedia · Wikivoyage · Wikimedia Commons · Tavily | none · none · none · `TAVILY_API_KEY` |
| Experiences (optional) | Viator · Travel Advisor | `VIATOR_API_KEY` · RapidAPI |
| 360° street imagery | Google public embeds · Mapillary (optional) | none · `MAPILLARY_TOKEN` |
| Auth | Clerk | publishable key + JWKS |
| Database & storage | Supabase | `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` |
| Media | Cloudinary | `CLOUDINARY_*` |
| Payments | Razorpay (test mode) | `RAZORPAY_API_KEY`, `RAZORPAY_API_SECRET` |

---

## 🚀 Getting started

**Prerequisites:** Node 18+, Python 3.11, a Supabase project, a Clerk app, and at least a Gemini API key. Other keys unlock more tools; without them those tools say so instead of making things up.

```bash
# 1. Clone
git clone https://github.com/divyanshux-tech/agent-repo.git
cd agent-repo

# 2. Backend
cd backend
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env              # fill in keys (see below)
uvicorn main:app --reload --port 8000

# 3. Database: run backend/db/setup_all.sql in the Supabase SQL editor

# 4. Frontend (new terminal)
cd frontend
npm install
cp .env.example .env
npm run dev                       # http://localhost:5173
```

### Backend `.env`

```env
# core
GEMINI_API_KEY=
GROQ_API_KEY=
SUPABASE_URL=
SUPABASE_SERVICE_KEY=
CLERK_PUBLISHABLE_KEY=
CLERK_JWKS_URL=
ALLOWED_ORIGINS=http://localhost:5173

# travel & places
AVIATIONSTACK_API_KEY=
RAPIDAPI_KEY=
RAPIDAPI_INDIAN_RAIL_HOST=
OPENTRIPMAP_API_KEY=
GEOAPIFY_KEY=
TAVILY_API_KEY=
VIATOR_API_KEY=
MAPILLARY_TOKEN=

# media & payments
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
RAZORPAY_API_KEY=
RAZORPAY_API_SECRET=

# models & limits (optional)
GEMINI_CHAT_MODEL=
GEMINI_LIVE_MODEL=
GEMINI_LIVE_VOICE=
FREE_CHAT_SESSIONS=2
FREE_VOICE_SESSIONS=2
LIVE_SESSION_LIMIT_S=
```

### Frontend `.env`

```env
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000
VITE_CLERK_PUBLISHABLE_KEY=
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_MAPILLARY_TOKEN=
```

---

## 🧪 Testing

```bash
cd backend && python -m pytest -q     # agents, tools, routers, map points
cd frontend && npx vite build         # production build check
```

The backend suite has 20 test modules (115 tests) covering the agents, the tool registry, guest quotas, threads, gems, safety, diary and the map endpoint.

---

## 📦 Deployment

```mermaid
flowchart LR
    Dev["git push → main"] --> GH[(GitHub<br/>divyanshux-tech/agent-repo)]
    GH -- "auto-deploy<br/>root: frontend" --> V["▲ Vercel<br/>React static build"]
    GH -- "render.yaml blueprint<br/>root: backend" --> R["Render web service<br/>nura-backend · Singapore<br/>uvicorn main:app"]
    V -- "VITE_API_URL / VITE_WS_URL" --> R
    R --> SB[("Supabase")]
    R --> EXT["External APIs"]
    V --> CK["Clerk"]
    R --> CK
```

| Layer | Where | Notes |
|---|---|---|
| Frontend | Vercel | Root directory `frontend`, env vars `VITE_*` |
| Backend | Render (`render.yaml`) | Free plan sleeps after ~15 min idle (first request ~1 min); health check `/health`; auto-deploys on push to `main` |
| Database | Supabase | Run `backend/db/setup_all.sql` once |
| Media | Cloudinary / Supabase Storage | Gem and diary photos, vault documents |
| Auth | Clerk | Same publishable key on Vercel and Render |

---

## 📂 Repository structure

```
agent-repo/
├── backend/
│   ├── main.py                      # FastAPI app, CORS, router mounting, /health
│   ├── agents/                      # Trip pipeline specialists
│   │   ├── orchestrator.py          #   intent, slots, state, agent fan-out
│   │   ├── travel.py                #   flights (Aviationstack) + trains (Indian Rail)
│   │   ├── hotel_agent.py           #   OpenTripMap → OSM Overpass
│   │   ├── activity_agent.py        #   season-aware catalog
│   │   ├── expense.py               #   food + local transport
│   │   ├── budget_optimizer.py      #   one-wallet ranking, sustainability, crowd score
│   │   └── itinerary.py             #   day-by-day plans
│   ├── routers/                     # agent, guide, live, gems, safety, diary, chat, voice,
│   │                                # trips, bookings, companion, travel, hotels, …
│   ├── services/
│   │   ├── agent/                   # chat_agent.py, live_gateway.py, persona.py
│   │   ├── tools/                   # registry.py + 50 tools by group
│   │   ├── providers/               # osm, geo, routing, weather, wikivoyage, wikiplaces,
│   │   │                            # panorama, tours, gems, safety, viator, travel_advisor…
│   │   ├── conversation/            # NLU schema, clarification, state updater
│   │   ├── voice/                   # Whisper/Edge fallback gateway, Gemini Live gateway
│   │   ├── rag_service.py · llm_cache.py · llm_provider.py · irctc.py · …
│   ├── data/                        # curated JSON + embeddings (see Data & storage)
│   ├── db/setup_all.sql             # Supabase schema
│   ├── tests/                       # pytest suite
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── App.jsx                  # routes
│   │   ├── pages/                   # Landing, Chat, Voice, Itinerary, Vault, Auth
│   │   │   ├── site/                # PlanTrip, Tours360, LocalInsights, Checklist, Safety,
│   │   │   │                        # Safarnama, Destinations, Guide, VoiceAgent, Features
│   │   │   ├── explore/             # Things to do: home, state, destination, attraction
│   │   │   └── gems/                # Hidden gems, gem page, share a gem
│   │   ├── components/              # site menu, explore UI, result cards, panorama viewer,
│   │   │                            # compass loader, maps, voice UI
│   │   ├── lib/                     # api, live voice, streetview, localmap, checklist,
│   │   │                            # gems, safety, diary, vault, identity, viewControl
│   │   └── data/                    # vrTours.json, photo catalog
│   ├── scripts/build-india-photos.mjs
│   └── package.json
├── docs/ · ARCHITECTURE.md · BACKEND.md · AGENTS.md · implementation.md
└── render.yaml                      # Render blueprint for the backend
```

---

## 🔒 Security & privacy

- All third-party keys stay on the backend; the browser only calls our API (plus keyless public tiles and embeds).
- Signed-in users are verified with Clerk JWTs (JWKS). Guests get a device id and a small free quota (`FREE_CHAT_SESSIONS`, `FREE_VOICE_SESSIONS`); their threads can be claimed after sign-in.
- The live voice proxy only fetches on-screen images from allowlisted hosts.
- Secrets are never committed: use `.env` locally and `sync: false` env vars on Render.
- Every card shows its source (`attribution`); Safar does not invent prices, safety scores or phone numbers.

---

<div align="center">

**Safar — Plan Through Us**

*Built by Dhruv and Divyanshu · B.Tech CSE 2023–2027*

</div>
