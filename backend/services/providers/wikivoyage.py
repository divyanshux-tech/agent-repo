"""
City guide from Wikivoyage — free, keyless, written by travellers.

Extracts, for any destination that has a Wikivoyage article:
  * listings under See / Do / Eat / Drink / Buy / Sleep (name, price, hours, description…)
  * prose for Understand, Get around, Stay safe
  * the monthly climate chart → a computed "best time to visit"

Content is CC BY-SA 4.0 — attribution with a link is required.
"""
from __future__ import annotations

import re
from typing import Dict, List, Optional

from services.providers.base import ProviderUnavailable, cached, fetch_json, norm

API = "https://en.wikivoyage.org/w/api.php"
GUIDE_TTL = 3 * 24 * 3600
LISTING_TYPES = ("see", "do", "eat", "drink", "buy", "sleep", "listing", "go")
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
SECTION_KEYS = {
    "see": "see", "do": "do", "eat": "eat", "drink": "drink", "buy": "buy", "sleep": "sleep",
    "stay safe": "stay_safe", "understand": "understand", "get around": "get_around",
    "get in": "get_in", "stay healthy": "stay_healthy", "respect": "respect", "cope": "cope",
}


# ── wikitext helpers ─────────────────────────────────────────────────────────
def _find_templates(text: str, names: tuple[str, ...]) -> List[tuple[int, str, str]]:
    """Return (position, template_name, body) for top-level {{name ...}} blocks."""
    out = []
    i = 0
    low = text.lower()
    while True:
        i = low.find("{{", i)
        if i == -1:
            break
        m = re.match(r"\{\{\s*([a-zA-Z ]+?)\s*(\||\}\}|\n)", text[i:])
        name = m.group(1).strip().lower() if m else ""
        depth, j = 0, i
        while j < len(text) - 1:
            if text[j:j + 2] == "{{":
                depth += 1
                j += 2
                continue
            if text[j:j + 2] == "}}":
                depth -= 1
                j += 2
                if depth == 0:
                    break
                continue
            j += 1
        if name in names:
            out.append((i, name, text[i + 2:j - 2]))
        i = j if j > i else i + 2
    return out


def _split_params(body: str) -> Dict[str, str]:
    """Split a template body on top-level pipes into key=value params."""
    parts, buf, depth_c, depth_s = [], [], 0, 0
    k = 0
    while k < len(body):
        two = body[k:k + 2]
        if two == "{{":
            depth_c += 1; buf.append(two); k += 2; continue
        if two == "}}":
            depth_c -= 1; buf.append(two); k += 2; continue
        if two == "[[":
            depth_s += 1; buf.append(two); k += 2; continue
        if two == "]]":
            depth_s -= 1; buf.append(two); k += 2; continue
        ch = body[k]
        if ch == "|" and depth_c == 0 and depth_s == 0:
            parts.append("".join(buf)); buf = []
        else:
            buf.append(ch)
        k += 1
    parts.append("".join(buf))
    params: Dict[str, str] = {}
    positional = 0
    for p in parts[1:]:
        if "=" in p:
            key, val = p.split("=", 1)
            params[key.strip().lower()] = val.strip()
        else:
            params[str(positional)] = p.strip()
            positional += 1
    return params


def clean(text: str) -> str:
    """Wikitext → readable plain text."""
    if not text:
        return ""
    t = re.sub(r"<ref[^>]*?/>", "", text)
    t = re.sub(r"<ref[^>]*>.*?</ref>", "", t, flags=re.S)
    t = re.sub(r"<!--.*?-->", "", t, flags=re.S)
    # drop nested templates (innermost first)
    for _ in range(4):
        t = re.sub(r"\{\{[^{}]*\}\}", "", t)
    t = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]+)\]\]", r"\1", t)   # [[a|b]] → b
    t = re.sub(r"\[https?://\S+\s+([^\]]+)\]", r"\1", t)       # [url label] → label
    t = re.sub(r"\[https?://\S+\]", "", t)
    t = re.sub(r"'{2,}", "", t)
    t = re.sub(r"<[^>]+>", "", t)
    t = re.sub(r"^[*#:;]+\s*", "", t, flags=re.M)
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def split_sections(wikitext: str) -> Dict[str, str]:
    """Top-level (==) sections keyed by normalised heading."""
    sections: Dict[str, str] = {}
    matches = list(re.finditer(r"^==\s*([^=].*?)\s*==\s*$", wikitext, re.M))
    for idx, m in enumerate(matches):
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(wikitext)
        sections[norm(m.group(1))] = wikitext[m.end():end]
    return sections


def parse_listings(section_text: str, default_type: str, limit: int = 25) -> List[dict]:
    out = []
    for _, name, body in _find_templates(section_text, LISTING_TYPES):
        p = _split_params(body)
        title = clean(p.get("name", ""))
        if not title:
            continue
        lat, lon = p.get("lat"), p.get("long") or p.get("lon")
        out.append({
            "name": title,
            "type": default_type if name == "listing" else name,
            "description": clean(p.get("content") or p.get("description") or "")[:500] or None,
            "price": clean(p.get("price", "")) or None,
            "hours": clean(p.get("hours", "")) or None,
            "address": clean(p.get("address", "")) or None,
            "directions": clean(p.get("directions", "")) or None,
            "phone": clean(p.get("phone", "")) or None,
            "url": p.get("url") or None,
            "lat": float(lat) if lat and re.match(r"^-?\d+(\.\d+)?$", lat) else None,
            "lon": float(lon) if lon and re.match(r"^-?\d+(\.\d+)?$", lon) else None,
        })
        if len(out) >= limit:
            break
    return out


def parse_climate(wikitext: str) -> Optional[dict]:
    """Read {{climate chart}} → monthly lows/highs/rain and a computed best season."""
    tpls = _find_templates(wikitext, ("climate chart",))
    if not tpls:
        return None
    p = _split_params(tpls[0][2])
    nums = []
    for i in range(1, 37):
        v = p.get(str(i), "")
        try:
            nums.append(float(v))
        except ValueError:
            return None
    months = []
    for m in range(12):
        lo, hi, rain = nums[m * 3], nums[m * 3 + 1], nums[m * 3 + 2]
        mean = (lo + hi) / 2
        # comfortable: mild mean temp, not scorching days, not monsoon-wet
        comfort = 15 <= mean <= 29 and hi <= 35 and rain <= 80
        months.append({"month": MONTHS[m], "low_c": lo, "high_c": hi, "rain_mm": rain, "comfortable": comfort})
    best = [m["month"] for m in months if m["comfortable"]]
    avoid_heat = [m["month"] for m in months if m["high_c"] >= 38]
    avoid_rain = [m["month"] for m in months if m["rain_mm"] >= 150]
    return {"months": months, "best_months": best, "hot_months": avoid_heat, "wet_months": avoid_rain}


# ── public API ───────────────────────────────────────────────────────────────
async def _fetch_page(title: str) -> dict:
    data = await fetch_json(
        API,
        params={"action": "parse", "page": title, "prop": "wikitext", "redirects": 1, "format": "json", "formatversion": 2},
        provider="wikivoyage",
    )
    if "error" in data:
        raise ProviderUnavailable(f"wikivoyage: {data['error'].get('info', 'not found')}")
    return data["parse"]


async def _search_title(query: str) -> Optional[str]:
    data = await fetch_json(
        API,
        params={"action": "query", "list": "search", "srsearch": query, "srlimit": 1, "format": "json", "formatversion": 2},
        provider="wikivoyage",
    )
    hits = (data.get("query") or {}).get("search") or []
    return hits[0]["title"] if hits else None


async def city_guide(place: str) -> dict:
    """Full parsed guide for a destination, or raise ProviderUnavailable."""
    q = (place or "").strip()

    async def load():
        try:
            page = await _fetch_page(q)
        except ProviderUnavailable:
            title = await _search_title(f"{q} India")
            if not title:
                raise
            page = await _fetch_page(title)
        wt = page["wikitext"]
        if re.match(r"\s*#redirect", wt, re.I) or len(wt) < 400:
            raise ProviderUnavailable(f"wikivoyage: no usable article for '{q}'")
        sections = split_sections(wt)
        guide = {"title": page["title"], "url": f"https://en.wikivoyage.org/wiki/{page['title'].replace(' ', '_')}"}
        for heading, key in SECTION_KEYS.items():
            body = sections.get(heading)
            if body is None:
                continue
            if key in ("see", "do", "eat", "drink", "buy", "sleep"):
                guide[key] = parse_listings(body, key)
            else:
                guide[key] = clean(body)[:2500]
        guide["climate"] = parse_climate(wt)
        intro = wt[: (min((m.start() for m in re.finditer(r"^==", wt, re.M)), default=1500))]
        guide["intro"] = clean(intro)[:800]
        return guide

    return await cached(f"wv:{norm(q)}", GUIDE_TTL, load)


def attribution(guide: dict) -> str:
    return f"Travel guide content from Wikivoyage ({guide.get('url')}), CC BY-SA 4.0"
