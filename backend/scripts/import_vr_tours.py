#!/usr/bin/env python3
"""
Build data/vr_tours.json (curated 360° tours with several labelled viewpoints
per site and a short story for the voice guide) and data/hidden_gems.json
(curated lesser-known places with how-to-reach and local tips).

Source: a tour file in the SafarX format (src/data/vrTours.json in the SafarX
reference project, which hand-verified every image as a true equirectangular
360° file on Wikimedia Commons). Only the fields this project uses are kept,
and the credit line of every image is preserved — the viewer shows it on screen.

    python scripts/import_vr_tours.py                       # download from GitHub
    python scripts/import_vr_tours.py --source path/to/vrTours.json
    python scripts/import_vr_tours.py --verify              # also check every image still resolves

Run from the backend folder. Writes data/vr_tours.json.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

DEFAULT_SOURCE = "https://raw.githubusercontent.com/garvbahl37-gif/SafarX/main/src/data/vrTours.json"
DEFAULT_GEMS = "https://raw.githubusercontent.com/garvbahl37-gif/SafarX/main/src/data/hiddengems.json"
OUT = Path(__file__).resolve().parents[1] / "data" / "vr_tours.json"
GEMS_OUT = Path(__file__).resolve().parents[1] / "data" / "hidden_gems.json"
UA = {"User-Agent": "NuraTravel-TourImport/1.0 (+https://github.com/divyanshux-tech/agent-repo)"}


def read_source(src: str) -> list:
    if src.startswith("http"):
        req = urllib.request.Request(src, headers=UA)
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode("utf-8"))
    return json.loads(Path(src).read_text(encoding="utf-8"))


def vantages_of(t: dict) -> list:
    out = []
    for i, p in enumerate(t.get("panoramas") or []):
        if p and p.get("url"):
            out.append({"label": p.get("label") or f"View {i + 1}", "url": p["url"], "credit": p.get("credit")})
    if not out and t.get("panorama"):
        out.append({"label": t.get("name") or "360° view", "url": t["panorama"], "credit": t.get("panoramaCredit")})
    return out


def story_of(t: dict) -> dict | None:
    s = t.get("story") or {}
    if not s:
        return None
    v = s.get("visiting") or {}
    return {
        "tagline": s.get("tagline"),
        "intro": s.get("intro"),
        "history": s.get("history"),
        "visiting": {
            "best_time": v.get("bestTime"), "hours": v.get("hours"), "entry": v.get("entry"),
            "duration": v.get("duration"), "nearest_airport": v.get("nearestAirport"),
            "nearest_station": v.get("nearestStation"),
        } if v else None,
        "see_this": [{"title": x.get("title"), "detail": x.get("detail")} for x in s.get("seeThis") or [] if x],
    }


def aliases_of(t: dict) -> list:
    name = t.get("name") or ""
    out = set()
    if "," in name:
        out.add(name.split(",")[0].strip())
    if "&" in name:
        out.update(x.strip() for x in name.split(",")[0].split("&"))
    return sorted(a for a in out if a and a != name)


def reachable(url: str) -> bool:
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers=UA, method="HEAD")
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.status == 200 and r.headers.get("Content-Type", "").startswith("image/")
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 3:
                time.sleep(3 + attempt * 4)
                continue
            return False
        except (urllib.error.URLError, TimeoutError):
            return False
    return False


def import_gems(src: str) -> int:
    """Curated hidden gems: where, why, how to reach, local tips, photos. Social counters are left out."""
    gems = []
    for g in read_source(src):
        if g.get("latitude") is None or not g.get("title"):
            continue
        gems.append({
            "id": g.get("id"), "name": g["title"], "location": g.get("location"), "state": g.get("state"),
            "category": g.get("category"), "region": g.get("region"), "description": g.get("description"),
            "images": [u for u in (g.get("images") or []) if isinstance(u, str)][:3],
            "best_time": g.get("best_time_visit"), "how_to_reach": g.get("how_to_reach"),
            "local_tips": g.get("local_tips"), "accessibility": g.get("accessibility"),
            "connectivity": g.get("connectivity"), "significance": g.get("cultural_significance"),
            "nearby": g.get("nearby_attractions") or [], "distance_note": g.get("distance"),
            "lat": g["latitude"], "lon": g["longitude"],
        })
    GEMS_OUT.write_text(json.dumps(gems, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Wrote {len(gems)} hidden gems to {GEMS_OUT}")
    return len(gems)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default=DEFAULT_SOURCE)
    ap.add_argument("--gems-source", default=DEFAULT_GEMS)
    ap.add_argument("--verify", action="store_true", help="HEAD-check every image (slow, polite)")
    args = ap.parse_args()

    raw = read_source(args.source)
    tours, dropped = [], 0
    for t in raw:
        vantages = vantages_of(t)
        if args.verify:
            ok = []
            for v in vantages:
                if reachable(v["url"]):
                    ok.append(v)
                else:
                    print(f"  ✗ {t.get('name')}: {v['label']}", file=sys.stderr)
                time.sleep(0.4)
            dropped += len(vantages) - len(ok)
            vantages = ok
        if not vantages or t.get("latitude") is None:
            continue
        tours.append({
            "id": t["id"], "name": t["name"], "region": t.get("country"), "category": t.get("category"),
            "lat": t["latitude"], "lon": t["longitude"], "aliases": aliases_of(t),
            "description": t.get("description"), "highlights": t.get("highlights") or [],
            "vantages": vantages, "story": story_of(t),
        })

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(tours, ensure_ascii=False, indent=1), encoding="utf-8")
    views = sum(len(t["vantages"]) for t in tours)
    print(f"Wrote {len(tours)} tours with {views} viewpoints to {OUT}" + (f" ({dropped} dead images dropped)" if dropped else ""))
    import_gems(args.gems_source)
    return 0


if __name__ == "__main__":
    sys.exit(main())
