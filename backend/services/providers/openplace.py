"""
Free, keyless place details. This replaces Google Places (no card, no key, no quota):

  * Wikipedia  : the place's article: short description, extract and page link
  * Wikidata   : official website, visitors per year, year built, heritage status (e.g. UNESCO)
  * Commons    : up to 8 freely licensed photos, each with author and licence credit
  * OpenStreetMap (Overpass): opening hours, entry fee, wheelchair access, phone and website

Every source is open data and may be cached, unlike Google content. Credits are returned with the
data and shown in the UI: Wikipedia/Wikidata (CC BY-SA / CC0), Commons (each photo's own licence),
OSM (ODbL).
"""
from __future__ import annotations

import asyncio
import html
import re
from typing import Optional

from services.providers import osm
from services.providers.base import ProviderUnavailable, cached, fetch_json, norm

WIKI = "https://en.wikipedia.org/w/api.php"
WIKIDATA = "https://www.wikidata.org/w/api.php"
COMMONS = "https://commons.wikimedia.org/w/api.php"
TTL = 7 * 24 * 3600
ATTRIBUTION = ["Wikipedia & Wikidata (CC BY-SA / CC0)", "Photos: Wikimedia Commons (credited)", "© OpenStreetMap contributors (ODbL)"]

_TAGS = re.compile(r"<[^>]+>")


def _plain(s: Optional[str]) -> str:
    return html.unescape(_TAGS.sub("", s or "")).strip()


# ── Wikipedia ────────────────────────────────────────────────────────────────
async def _wiki_page(title: Optional[str], query: str) -> Optional[dict]:
    """The Wikipedia page for an exact title, or the best search hit for the query."""
    async def load():
        params = {"action": "query", "format": "json", "formatversion": 2, "redirects": 1,
                  "prop": "extracts|pageprops|info|description", "exintro": 1, "explaintext": 1, "exsentences": 4,
                  "ppprop": "wikibase_item", "inprop": "url"}
        if title:
            params["titles"] = title
        else:
            params.update(generator="search", gsrsearch=query, gsrlimit=1)
        data = await fetch_json(WIKI, params=params, provider="wikipedia")
        pages = [p for p in (data.get("query") or {}).get("pages") or [] if not p.get("missing")]
        if not pages:
            return {}
        p = pages[0]
        return {"title": p.get("title"), "url": p.get("fullurl"), "description": p.get("description"),
                "extract": p.get("extract"), "qid": (p.get("pageprops") or {}).get("wikibase_item")}

    page = await cached(f"op:wiki:{norm(title or '')}:{norm(query)}", TTL, load)
    return page or None


# ── Wikidata ─────────────────────────────────────────────────────────────────
def _claims(entity: dict, prop: str) -> list:
    return [c.get("mainsnak", {}).get("datavalue", {}).get("value") for c in (entity.get("claims") or {}).get(prop, [])
            if c.get("mainsnak", {}).get("datavalue")]


async def _wikidata(qid: str) -> dict:
    async def load():
        data = await fetch_json(WIKIDATA, provider="wikidata", params={
            "action": "wbgetentities", "ids": qid, "props": "claims", "format": "json"})
        ent = (data.get("entities") or {}).get(qid) or {}
        facts: dict = {}
        site = _claims(ent, "P856")
        if site:
            facts["website"] = site[0]
        # visitors per year: take the most recent statement
        visits = []
        for c in (ent.get("claims") or {}).get("P1174", []):
            amount = ((c.get("mainsnak") or {}).get("datavalue") or {}).get("value", {}).get("amount")
            year = None
            for q in ((c.get("qualifiers") or {}).get("P585") or []):
                t = ((q.get("datavalue") or {}).get("value") or {}).get("time", "")
                year = t[1:5] if t else None
            if amount:
                visits.append((year or "", int(float(amount))))
        if visits:
            year, n = sorted(visits)[-1]
            facts["visitors_per_year"] = n
            facts["visitors_year"] = year or None
        inception = _claims(ent, "P571")
        if inception and isinstance(inception[0], dict):
            t = inception[0].get("time", "")
            m = re.match(r"([+-])0*(\d+)", t)
            if m:
                yr = int(m.group(2))
                facts["built"] = f"{yr} BCE" if m.group(1) == "-" else str(yr)
        heritage_ids = [v.get("id") for v in _claims(ent, "P1435") if isinstance(v, dict)]
        if heritage_ids:
            labels = await fetch_json(WIKIDATA, provider="wikidata", params={
                "action": "wbgetentities", "ids": "|".join(heritage_ids[:5]), "props": "labels", "languages": "en",
                "format": "json"})
            facts["heritage"] = [((labels.get("entities") or {}).get(i, {}).get("labels") or {}).get("en", {}).get("value")
                                 for i in heritage_ids[:5]]
            facts["heritage"] = [h for h in facts["heritage"] if h]
        return facts

    try:
        return await cached(f"op:wd:{qid}", TTL, load)
    except ProviderUnavailable:
        return {}


# ── Wikimedia Commons ────────────────────────────────────────────────────────
def _commons_rows(data: dict, limit: int) -> list:
    rows = []
    pages = sorted(((data.get("query") or {}).get("pages") or []), key=lambda p: p.get("index", 0))
    for p in pages:
        info = (p.get("imageinfo") or [{}])[0]
        url = info.get("thumburl") or info.get("url")
        if not url or not re.search(r"\.(jpe?g|png|webp)$", p.get("title", ""), re.I):
            continue
        meta = info.get("extmetadata") or {}
        rows.append({
            "src": url, "width": info.get("thumbwidth"), "height": info.get("thumbheight"),
            "page": info.get("descriptionurl"),
            "credit": " · ".join(x for x in (_plain((meta.get("Artist") or {}).get("value"))[:80],
                                             (meta.get("LicenseShortName") or {}).get("value")) if x),
            "caption": _plain((meta.get("ImageDescription") or {}).get("value"))[:160],
        })
        if len(rows) >= limit:
            break
    return rows


async def commons_photos(query: str, lat: Optional[float] = None, lon: Optional[float] = None, limit: int = 8,
                         width: int = 800) -> list:
    """Freely licensed photos of a place: a title search first, then photos taken near the point."""
    async def load():
        base = {"action": "query", "format": "json", "formatversion": 2, "prop": "imageinfo",
                "iiprop": "url|extmetadata", "iiurlwidth": width,
                "iiextmetadatafilter": "Artist|LicenseShortName|ImageDescription"}
        data = await fetch_json(COMMONS, provider="commons", params={
            **base, "generator": "search", "gsrsearch": f"{query} filetype:bitmap", "gsrnamespace": 6, "gsrlimit": 20})
        rows = _commons_rows(data, limit)
        if len(rows) < limit // 2 and lat is not None and lon is not None:
            near = await fetch_json(COMMONS, provider="commons", params={
                **base, "generator": "geosearch", "ggscoord": f"{lat}|{lon}", "ggsradius": 800,
                "ggsnamespace": 6, "ggslimit": 20})
            seen = {r["src"] for r in rows}
            rows += [r for r in _commons_rows(near, limit) if r["src"] not in seen][: limit - len(rows)]
        return rows

    try:
        return await cached(f"op:commons:{norm(query)}:{width}", TTL, load)
    except ProviderUnavailable:
        return []


# ── OpenStreetMap ────────────────────────────────────────────────────────────
def _osm_words(s: str) -> list:
    return [w for w in re.findall(r"[a-z]{4,}", norm(s)) if w not in {"temple", "fort", "palace", "museum", "lake"}]


async def osm_tags(name: str, lat: float, lon: float) -> dict:
    """Practical tags of the OSM object with this name near the point."""
    words = _osm_words(name) or [norm(name)]
    rx = re.escape(max(words, key=len)) if words else ""
    if not rx:
        return {}
    q = (f'[out:json][timeout:15];nwr(around:1500,{lat},{lon})["name"~"{rx}",i]'
         f'[~"^(tourism|historic|amenity|leisure|natural|building)$"~"."];out tags center 5;')

    async def load():
        data = await osm.overpass(q)
        best = None
        for el in data.get("elements") or []:
            t = el.get("tags") or {}
            score = sum(k in t for k in ("opening_hours", "fee", "charge", "wheelchair", "website", "wikidata"))
            if best is None or score > best[0]:
                best = (score, el)
        if not best:
            return {}
        t = best[1].get("tags") or {}
        out = {
            "opening_hours": t.get("opening_hours"),
            "fee": t.get("charge") or ({"yes": "Entry fee", "no": "Free entry"}.get(t.get("fee", ""), t.get("fee"))),
            "wheelchair": {"yes": "Wheelchair accessible", "limited": "Partly wheelchair accessible",
                           "no": "Not wheelchair accessible"}.get(t.get("wheelchair", "")),
            "phone": t.get("phone") or t.get("contact:phone"),
            "website": t.get("website") or t.get("contact:website"),
            "osm_url": f"https://www.openstreetmap.org/{best[1].get('type')}/{best[1].get('id')}",
        }
        return {k: v for k, v in out.items() if v}

    try:
        return await cached(f"op:osm:{norm(name)}:{round(lat, 3)}:{round(lon, 3)}", TTL, load)
    except ProviderUnavailable:
        return {}


# ── all together ─────────────────────────────────────────────────────────────
async def details(name: str, city: Optional[str] = None, wiki: Optional[str] = None,
                  lat: Optional[float] = None, lon: Optional[float] = None) -> dict:
    query = " ".join(x for x in (name, city) if x)
    try:
        page = await _wiki_page(wiki, query)
    except ProviderUnavailable:
        page = None
    tasks = [commons_photos(page["title"] if page and page.get("title") else query, lat, lon)]
    tasks.append(_wikidata(page["qid"]) if page and page.get("qid") else asyncio.sleep(0, result={}))
    tasks.append(osm_tags(name, lat, lon) if lat is not None and lon is not None else asyncio.sleep(0, result={}))
    photos, facts, tags = await asyncio.gather(*tasks)
    return {
        "source": "open",
        "wikipedia": page,
        "facts": {**(facts or {}), **{k: v for k, v in (tags or {}).items() if k != "website"},
                  "website": (facts or {}).get("website") or (tags or {}).get("website")},
        "photos": photos,
        "attribution": ATTRIBUTION,
    }
