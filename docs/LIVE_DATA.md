# Live data for Things to do

The Things-to-do pages are static (JSON in `frontend/src/data/india/`). Live data is added on top of them. None of it uses an LLM, and none of it needs a credit card.

| Source | What it adds | Key | Cost |
|---|---|---|---|
| **Wikipedia + Wikidata** | Short description, official website, visitors per year, year built, heritage status (e.g. UNESCO) | none | free |
| **Wikimedia Commons** | Up to 8 freely licensed photos per place, each credited to its author and licence | none | free |
| **OpenStreetMap (Overpass)** | Opening hours, entry fee, wheelchair access, phone | none | free |
| **Tripadvisor via RapidAPI "Travel Advisor"** | Rating, review count, ranking ("#2 of 40 things to do in Agra"), awards, recent reviews, **and the bookable tours (with prices) that Tripadvisor attaches to each attraction** | `RAPIDAPI_KEY` | free Basic plan |
| *Viator Partner API (optional, off)* | Richer tour data and commission on bookings | `VIATOR_API_KEY` | free, but needs government-ID verification |

Two sources were dropped:

- **Google Places** needs a billing card. The open-data sources above replace its facts and photos.
- **Viator** needs ID verification. Tours now come from Tripadvisor's own offers through the same RapidAPI key. If a Viator key is ever added, the code prefers Viator automatically.

## Endpoints (`backend/routers/live.py`)

- `GET /api/v2/live/status`: which sources are on.
- `GET /api/v2/live/place?name=Amber Fort&city=Jaipur&state=Rajasthan&wiki=Amer Fort`: facts, photos, Tripadvisor rating and reviews. `/reviews` is an alias.
- `GET /api/v2/live/experiences?city=Jaipur&q=food&limit=8&sort=RATING|PRICE|DEFAULT`: bookable tours (Tripadvisor offers; Viator if a key is set).
- `GET /api/v2/live/popular?city=Agra`: the most-reviewed sights near a city (Tripadvisor).

## Keys

### RapidAPI Travel Advisor
1. Subscribe to **Travel Advisor** by **apidojo**, free Basic plan. Note that "Tripadvisor" (the API with Flights → Search Airport) is a *different* API; the code uses Travel Advisor.
2. Your `X-RapidAPI-Key` is the same key already in `RAPIDAPI_KEY`, so nothing new goes in `.env`.
3. In the RapidAPI playground, open **attractions/list-in-boundary** (or **attractions/list-by-latlng**) and press **Run** once to check that your plan includes it. The code tries `list-in-boundary` first and falls back to `list-by-latlng`.
4. To switch it off without removing the key, set `TRAVEL_ADVISOR_ENABLED=0`.

This is an unofficial API, not Tripadvisor's own. It can change without notice, and every field is read defensively. On any error the page simply shows the open data.

### Viator (optional, currently off)
Viator asks for government-ID verification before it issues links and keys, so it is not used. If you verify later:

1. Copy the key from partners.viator.com → API keys into `VIATOR_API_KEY`.
2. Restart. Tours then switch to Viator, with commission on bookings.

Add the keys to `backend/.env` locally and to the Render service's environment, then restart.

## Rules the code follows

- **Open data:**
  - Wikipedia and Wikidata are CC BY-SA and CC0; OSM is ODbL. Every Commons photo shows its author and licence and links to its file page.
  - It may all be cached; the code caches it for 7 days.
- **Tripadvisor:**
  - Shown live with a link back to Tripadvisor and labelled as such.
  - Cached for 6 hours to stay inside the free quota.
- **Viator:**
  - Every product shows its title, photo, rating, review count and from-price, and links to Viator, where the booking happens.

## Not yet verified with live keys

- Travel Advisor's `reviews/list` response shape.
- The `offer_group.offer_list` fields on attractions (`title`, `price`, `rounded_up_price`, `image_url`, `url`, `product_code`), which supply the tours.
- Viator (if ever switched on): its taxonomy field names and the `TRAVELER_RATING` sort value.

To check: call `/api/v2/live/status`, then `/place?name=Amber Fort&city=Jaipur`, then `/experiences?city=Jaipur`. If a section stays empty, look in the backend log for lines starting with `live tripadvisor` or `live viator`.
