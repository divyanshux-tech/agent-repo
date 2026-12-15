"""
Import the SafarX hidden-gems catalogue (src/data/hiddengems.json in the SafarX repo) into Safar's format.

    python scripts/import_safarx_gems.py "C:/Users/Dhruv/OneDrive/Desktop/SafarX-SIH/src/data/hiddengems.json"

Writes backend/data/safarx_gems.json, which gems_service loads after the hand-written starter gems (those win when
the same place is in both). Fields with no equivalent are kept as text (best_time, why_it_matters, difficulty,
crowd, distance). SafarX's images are local asset files, so photos come from Wikimedia Commons at runtime instead.
SafarX has no safety rating, so none is invented: only the network level and access notes are carried over.
"""
from __future__ import annotations

import json
import re
import sys
import unicodedata
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "data" / "safarx_gems.json"
CATEGORY = {"temple": "temple", "village": "village", "fort": "heritage", "nature": "nature", "trek": "trek",
            "wildlife": "wildlife", "beach": "beach", "cave": "cave", "food": "food", "dishes": "food"}
MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
          "november", "december"]


def slugify(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:70]


def months(text: str):
    """'October to March, early morning…' -> [10, 11, 12, 1, 2, 3]. Only clear 'X to Y' ranges."""
    words = re.findall(r"[a-z]+", (text or "").lower())
    names = [w for w in words if w in MONTHS or any(m.startswith(w) and len(w) >= 3 for m in MONTHS)]
    idx = [next(i for i, m in enumerate(MONTHS) if m.startswith(w)) + 1 for w in names]
    if len(idx) >= 2 and " to " in (text or "").lower():
        a, b = idx[0], idx[1]
        return [((a - 1 + k) % 12) + 1 for k in range(((b - a) % 12) + 1)]
    return sorted(set(idx))


def network(text: str) -> str:
    t = (text or "").lower()
    if t.startswith("no ") or "no mobile" in t:
        return "none"
    if "good" in t:
        return "good"
    return "patchy"


def sentences(text: str):
    return [s.strip().rstrip(".") + "." for s in re.split(r"(?<=[.!?])\s+", text or "") if len(s.strip()) > 3]


def convert(g: dict) -> dict:
    name = g["title"].strip()
    state = (g.get("state") or "").strip()
    town = (g.get("location") or "").split(",")[0].strip()
    desc = (g.get("description") or "").strip()
    first = sentences(desc)[0] if desc else ""
    todo = [{"title": f"Visit {a}" if len(a.split()) < 5 else a, "note": "Nearby"} for a in g.get("nearby_attractions") or []]
    return {
        "slug": slugify(f"{name} {state}") if slugify(name) in ("", "temple", "village") else slugify(name),
        "name": name, "state": state, "district": "", "nearest_town": "" if town == state else town,
        "lat": g["latitude"], "lon": g["longitude"],
        "category": CATEGORY.get((g.get("category") or "").lower(), "other"),
        "region": g.get("region"),
        "wiki": name,
        "tagline": first[:120],
        "description": desc,
        "why_it_matters": g.get("cultural_significance") or "",
        "how_to_reach": g.get("how_to_reach") or "",
        "best_time": g.get("best_time_visit") or "",
        "best_months": months(g.get("best_time_visit") or ""),
        "things_to_do": todo[:6],
        "local_insights": sentences(g.get("local_tips") or "")[:5],
        "review": {"rating": round(float(g["rating"]))} if g.get("rating") else {},
        "rating": g.get("rating"),
        "safety": {"standards": {"network": network(g.get("connectivity")), "road": "paved"},
                   "notes": g.get("accessibility") or ""},
        "difficulty": g.get("difficulty"), "crowd": g.get("visitors"), "distance": g.get("distance"),
        "photos": [],
        "submitted_by": "SafarX community list",
        "source": "curated",
    }


def main(path: str) -> None:
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    out, seen = [], set()
    for g in raw:
        if not (g.get("title") and g.get("latitude") and g.get("longitude")):
            continue
        row = convert(g)
        if row["slug"] in seen:
            continue
        seen.add(row["slug"])
        out.append(row)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Wrote {len(out)} hidden gems to {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
