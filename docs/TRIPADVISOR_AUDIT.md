# Tripadvisor audit: what to build for Plan Through Us

This doc does three things:

- Lists what Tripadvisor does, product by product.
- Says what we already have.
- Proposes an India-first version that is better for Indian travellers.

Every idea is marked with where it lives and how expensive it is to run:

- **Web**: the normal website. It is static or uses free APIs, with no LLM.
- **Agent**: the chat and voice co-pilot. It may use the LLM.
- **Free**: costs nothing beyond the hosting we already pay for (free APIs, open data, Supabase free tier).
- **Key**: needs one of the optional keys in `docs/LIVE_DATA.md` (Google, Viator, RapidAPI).

---

## 1. Tripadvisor, product by product

| # | Tripadvisor product | What it really is | Their weakness for India |
|---|---|---|---|
| 1 | **Things to do** (Viator inventory) | A catalogue of tours with "from ₹ per adult", rating, badges ("Likely to sell out", "Free cancellation"), category chips and "Must-dos" carousels | Western-tour heavy. Almost nothing about entry fees for ASI monuments, temple timings, dress codes, darshan queues or festival dates |
| 2 | **Product page** | Gallery, About, what's included and what isn't, accessibility, meeting point, sticky booking card, similar experiences | Generic. Nothing about getting there by train, local transport or seasonality |
| 3 | **Attraction pages** | Rating, ranking "#3 of 120 in Agra", reviews, photos, hours, "Suggested duration", nearby | Reviews are mostly English. No Hindi or Hinglish, no voice |
| 4 | **Hotels metasearch** | Compares OTA prices; price calendar; "Travellers' Choice" | No hostels, dharamshalas, homestays or govt guest houses (HPTDC, KTDC, IRCTC) |
| 5 | **Restaurants** (TheFork in Europe) | Ranking, cuisine filters, reservations | No veg/Jain markers, no thali prices, no street-food trails |
| 6 | **Reviews and UGC** | Star rating, trip type, date of visit, photos, "helpful" votes, owner replies, fraud detection | Shows nothing about crowds, how clean the place is, or how safe it is for women |
| 7 | **Travellers' Choice / Best of the Best** | Annual awards from the volume and score of reviews | — |
| 8 | **Forums** | Q&A by destination | Old, slow and hard to search |
| 9 | **Trips** (saves and the AI trip builder) | Save to a trip, a map of saves, an AI itinerary from saves | Ignores trains, budgets and the Indian holiday calendar |
| 10 | **Review summaries** (AI) | "Travellers say…" highlights | English only |
| 11 | **Price features** | Lowest-price guarantee, reserve now and pay later, free cancellation, price-drop alerts | — |
| 12 | **Discovery UI** | "Where to?" search, interest tiles, "Must-dos in amazing places", "Iconic places", trending themes, "Recently viewed" | — |

## 2. What we already have (as of this branch)

- **Things to do (static):**
  - 137 destinations across 36 states and UTs, with attractions, tips, best months and photos credited from Wikipedia.
  - Pages for each state, interest, destination and attraction.
  - Saved places, kept in localStorage.
  - Search, plus "in season now" picks.
- **Live layer (needs keys):**
  - Google and Tripadvisor ratings and reviews.
  - Google photos.
  - Viator bookable experiences.
  - Agent tools `place_reviews` and `find_experiences`.
- **Agent:**
  - Hinglish NLU and voice.
  - Real flights and IRCTC trains.
  - Hotels from OpenTripMap and OSM.
  - Budget optimiser, itinerary, weather, 360° views, companion checklist, document vault, trip memory.

What Tripadvisor has and we don't: first-party reviews, rankings and awards, a Q&A, a trip board with a map, price alerts, a "recently viewed" list, and accessibility info.

---

## 3. What to build, India-first

### A. Website (no LLM)

| Idea | Why it beats Tripadvisor | Data source | Cost |
|---|---|---|---|
| **A1. Our own reviews (Safar Reviews)** | Rate a place on India-relevant aspects: crowd, cleanliness, safety for women, accessibility, value and guide quality, plus "visited in month X". Reviews in Hindi, Hinglish or English. | Supabase table `place_reviews` (place_key, user_id, stars, aspects jsonb, month, lang, text, photos), Clerk login, Cloudinary for photos | Free |
| **A2. Aspect bars** ("Crowd: low in Feb, very high in Oct") | Tripadvisor shows one number. We show *when* to go and *what* to expect | Aggregates from A1, plus `peak_months` already in destinations.json | Free |
| **A3. India facts box** on each monument | Entry fee (Indian, foreigner and SAARC), closed day (e.g. Taj on Fridays), photography fee, dress code, nearest railway station and its code | ASI ticket list (data.gov.in), our JSON, `rail_tools` station lookup | Free |
| **A4. Festival calendar** ("What's on in March") | Hornbill, Pushkar, Hampi Utsav, Durga Puja, Thrissur Pooram, with dates, and the places that light up | `states.json` festivals plus a dated `festivals.json` kept by hand | Free |
| **A5. "How to reach by train" strip** on each destination | Tripadvisor never mentions trains, yet they are how most of India travels | Indian Rail API (existing), station codes | Key (RapidAPI, existing) |
| **A6. Weather and crowd heatmap** by month | Shows when to go on one strip: temperature, rain and crowd level | Open-Meteo climate API, plus crowd data from A2 | Free |
| **A7. Rankings and awards** ("#2 of 18 in Jaipur", "Safar Travellers' Pick 2027") | Our own ranking once A1 has volume. Until then, Google and Tripadvisor counts | A1, the live layer | Free |
| **A8. Trip board** (saved places on a map, grouped by state, with a drag order) | Upgrades the saved page we have now. One click: "Turn into itinerary" sends it to the agent | localStorage, then Supabase `saved_places` once the user is logged in. Map with Leaflet and OSM tiles | Free |
| **A9. Recently viewed and "Because you looked at Hampi"** | Same pattern as Tripadvisor, offline | localStorage, plus `similarDestinations()` | Free |
| **A10. Accessibility and family filters** | Wheelchair access, step-free, child-friendly, senior-friendly. Tripadvisor has this only on tours | Tags in our JSON, then confirmed by A1 aspect votes | Free |
| **A11. Budget badges** ("Doable in ₹2,000/day") | Indian budget travellers want this first | Static cost profiles from the expense estimator, already in the backend | Free |
| **A12. Veg, Jain and street-food trails** for each city | TheFork can't do this | OSM `diet:vegetarian` tags via Overpass, plus a hand-made trail list | Free |
| **A13. Q&A for each place** (forum-lite) | Short questions with upvotes, answered by locals and past visitors. Fresh, unlike old forum threads | Supabase `place_questions` and `place_answers` | Free |
| **A14. Price-drop and seat alerts** | "Tell me when Rajdhani 3A for 12 Mar has seats", or when a Viator tour drops in price | A cron job (Render cron or Supabase pg_cron) re-checks Indian Rail or Viator and sends web push or email | Key |
| **A15. Offline pack** (PWA) | Save a destination page, map and checklist for places with no network (Spiti, Ladakh, Northeast) | Vite PWA plugin, cached JSON and photos | Free |
| **A16. 360° preview on every card** | Tripadvisor has none. We already have it | Existing panorama, with a link to `/voice?place=` | Free |
| **A17. SEO pages** ("Things to do in Hampi in December") | Static pages generated from our JSON. Brings in free traffic, which Tripadvisor lives on | Vite SSG or prerendering | Free |

### B. Agent (LLM allowed)

| Idea | What it does | Builds on | Cost |
|---|---|---|---|
| **B1. Review summary in your language** | "Log kya keh rahe hain Amber Fort ke baare mein?" gets a 3-line Hinglish summary of Google, Tripadvisor and Safar reviews, with pros, cons and the best time | `place_reviews` tool, plus the LLM summarising | Key + LLM |
| **B2. Saved places to trip in one sentence** | "Mere saved places ko 5 din ki trip bana do, ₹30k budget, train se": itinerary, trains, hotels and budget | Trip board (A8), existing optimiser and itinerary | Free + LLM |
| **B3. Bookable picks inside the itinerary** | Each itinerary day shows 1–2 Viator tours that fit the time slot and budget, with a "Book on Viator" link | `find_experiences`, itinerary generator | Key |
| **B4. "Is it worth it?" verdict** | Uses rating, crowd level for the month, weather, entry fee and distance to say "go at 7am, skip weekends" | live reviews, A2, A3, weather tool | Key + LLM |
| **B5. Voice review capture** | After the trip the companion asks "Hampi kaisa laga?" and turns the spoken answer into a structured Safar review (stars and aspects) for the user to confirm | Bhashini ASR, A1 table | Free + LLM |
| **B6. Q&A answerer** | Answers questions from A13 using RAG over our JSON and past answers, and marks them as "AI answer, unverified" until a human upvotes | RAG layer (existing), A13 | Free + LLM |
| **B7. Proactive trip nudges** | "Your Taj visit is on Friday, and it's closed Fridays. Move it to Thursday?" | A3 closed days, companion service | Free |
| **B8. Festival-aware planning** | "Plan Nagaland in December" puts the Hornbill dates and stays at the centre of the plan | A4, destination agent | Free + LLM |
| **B9. Group decisions** | Share a trip board link; friends vote on places; the agent plans around the winners | A8 + Supabase `board_votes` | Free + LLM |
| **B10. Price watcher agent** | "Watch this for me" turns the A14 alert into a chat follow-up when it fires | A14, history | Key |

---

## 4. Suggested order

1. **A1, A2 and A7: our own reviews, aspect bars and rankings.**
   - Without first-party data we only resell Google and Tripadvisor.
   - This is the biggest gap and costs nothing.
   - Needs 2 Supabase tables, an `/api/v2/reviews` router and a review form on the attraction page.
2. **A3 India facts, A6 weather and crowd strip, A4 festival calendar.** Mostly static data with high trust value.
3. **A8 trip board and B2 saved-to-trip.** This turns browsing into planning, and planning is what the product is for.
4. **B1 review summaries and B3 bookable picks in the itinerary.** These use the live keys we just added.
5. **A14 and B10 alerts, A15 offline pack, A17 SEO pages.**

## 4b. Second pass (Dec 2026): Tripadvisor's newest moves and more ideas

**Sources.** Tripadvisor's own pages (tripadvisor.in, the attraction and Trips pages) block automated reading. This pass uses three sources:

- Tripadvisor's newsroom, mainly the "Winter Update" of 17 Nov 2026 and the July 2026 Google release.
- The 13 screenshots we analysed earlier.
- General product knowledge of Tripadvisor's site, marked *(general)*.

### What Tripadvisor shipped recently, and our India version

| Their move | Our version | Where | Cost |
|---|---|---|---|
| **Viator inside ChatGPT, Claude and Gemini** as a connected app (more than 425k experiences findable from AI assistants) | **C1. Safar as an MCP server / ChatGPT app.** Our tool registry already produces function declarations, so expose `discover_places`, `find_experiences`, the train tools and `place_reviews` as an MCP server. Anyone asking Claude or ChatGPT about India travel then reaches Safar. Cheapest growth channel we have. | Agent | Free |
| **Conversational assistant on listings**: answers "is pickup included?", "is it OK for kids?" from the listing | **C2. "Ask about this place" box** on every attraction page. Answers come from our static JSON (hours, tips, goodToKnow) through RAG, with voice in Hindi or Hinglish. | Agent | Free + LLM |
| **Cancel for any reason** add-on | **C3. Refund calculator.** Before booking, show what you get back if you cancel: IRCTC cancellation rules by class and hours before departure, TDR, airline fare rules, and Viator free-cancellation cut-offs. All of it is rules, no LLM. | Web + Agent | Free |
| **Listings and reviews in the browser's language** | **C4. Hindi pages.** Translate the UI labels (one i18n file), add `about_hi` to the most visited destinations over time, and show reviews in the reader's language first. | Web | Free |
| **Pickup details** on tickets (vehicle, driver, child seats, accessibility) | **C5. "Getting to the gate" card.** From the nearest station or airport: auto, metro and bus with fares. Built on `city_explorer` and `leg_options`, which already exist. | Web | Free |
| **Group bookings up to 30** | **C6. Group trip mode.** Invite friends to a trip board, vote on places, and split costs per person with a settle-up summary. Builds on the shared-wallet model. | Web + Agent | Free |
| **AR glasses (Snap SPECS)**: nearby sights, translated reviews, phrase help | **C7. "Look around" mode** on mobile. Uses GPS to list what's near you, the story of each place, local phrases and the 360° view. Built on `discover_places`, the phrases tool and the panorama. No AR hardware needed. | Web (mobile) | Free |
| **Indicative hotel prices** from historic data on Explore pages | **C8. "Typical cost" from our own searches.** Log the hotel and train prices our agents already fetch, anonymised, in Supabase. Then show "usually ₹1,800–2,600 in March" and the cheapest months. It becomes our own price history. | Web | Free |
| **Trends report** | **C9. "Trending in India this week".** Built from our own anonymised search and save counts: most saved places, rising destinations. | Web | Free |

### Long-standing Tripadvisor features we still lack *(general)*

| Their feature | Our India-first version | Where | Cost |
|---|---|---|---|
| Review **mention chips** ("sunrise", "guide", "queue") and filters by traveller type, month and language | **C10.** The same on Safar Reviews (A1), with India-relevant filters: solo woman, family with elders, pilgrim group, budget backpacker | Web | Free |
| **Contributor levels, badges and a travel map** of places you've been | **C11. India collections.** "12 of 36 states", "UNESCO India 9 of 44", "Char Dham 2/4", "12 Jyotirlingas", "Northeast Seven Sisters". Badges come with reviews, and a shareable map card. Strong retention and very India-specific. | Web | Free |
| **Owner responses** to reviews | **C12. Verified local answers.** Homestay hosts and guides claim a listing and reply. Later, a local-guide directory with ratings, which Tripadvisor barely covers in India. | Web | Free |
| **"Nearby"** restaurants, hotels and sights with distance on every page | **C13.** A nearby strip from OSM through Overpass (existing `osm` provider): veg restaurants, ATMs, police and hospitals, and the closest railway station | Web | Free |
| **Map view** of a things-to-do list | **C14.** A Leaflet map with all the sights of a destination, a "plan a walking loop" button (`order_route` exists) and a 360° link | Web | Free |
| **"Book ahead / Likely to sell out"** signals | **C15.** India-specific signals: Tatkal opening times, the online-only ticket rule at Taj Mahal and Red Fort, permit lead times (Inner Line Permit, Protected Area Permit, Nanda Devi treks), and a "Kedarnath registration opens on…" banner | Web + Agent | Free |
| **Travellers' Choice** awards | **C16. Safar Travellers' Pick.** Awarded each season by aspect: "Cleanest heritage site", "Best for solo women", "Best monsoon trip" | Web | Free |
| **Forums** | Covered by A13 (Q&A). Add a **trip report** format with day-by-day posts, which Indian travel bloggers love | Web | Free |

### Recommended order after section 4

**C1 (MCP / ChatGPT app)** and **C11 (India collections)** give the most reach and retention for the least work. Next comes **C3 (refund calculator)**, which nobody in India does well and which builds trust before booking.

## 5. Things not to copy

- **Paid placement that looks like rankings.** Keep sponsored Viator cards clearly labelled, and keep them out of the rankings.
- **Scraped Tripadvisor review text kept on our side.** Show it live with a link back, and never store it. The RapidAPI source is unofficial. Plan to replace it with the official Tripadvisor Content API, or with our own reviews (A1).
- **Storing Google review text or photos.** Google's terms allow storing only place IDs.
