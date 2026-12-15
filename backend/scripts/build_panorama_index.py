"""
Build data/panoramas_verified.json: real 360° (equirectangular) images of
India from Wikimedia Commons, with coordinates and licence credit.

Every entry is checked against the Commons API, so the app never points at
a file that does not exist. Re-run occasionally to pick up new uploads:

    cd backend && python scripts/build_panorama_index.py
"""
from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services.providers.base import USER_AGENT  # noqa: E402
from services.providers.panorama import is_equirectangular  # noqa: E402

API = "https://commons.wikimedia.org/w/api.php"
ROOTS = [
    "Category:360° panoramas of India",
    "Category:Spherical panoramics in India",
    "Category:360° panoramics in India",
    "Category:360 panoramics in India",
]
MAX_DEPTH = 3
OUT = Path(__file__).resolve().parents[1] / "data" / "panoramas_verified.json"
TAG = re.compile(r"<[^>]+>")

client = httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=40)


def api(params: dict) -> dict:
    for attempt in range(5):
        r = client.get(API, params={"format": "json", "formatversion": 2, **params})
        if r.status_code == 200 and "error" not in r.json():
            return r.json()
        time.sleep(2 * (attempt + 1))
    r.raise_for_status()
    return r.json()


def members(cat: str, kind: str) -> list[str]:
    out, cont = [], {}
    while True:
        d = api({"action": "query", "list": "categorymembers", "cmtitle": cat, "cmtype": kind, "cmlimit": 500, **cont})
        out += [m["title"] for m in d["query"]["categorymembers"]]
        if "continue" not in d:
            return out
        cont = d["continue"]


def crawl() -> dict[str, str]:
    """file title -> the category it was found in"""
    files, seen, frontier = {}, set(), [(c, 0) for c in ROOTS]
    while frontier:
        cat, depth = frontier.pop()
        if cat in seen:
            continue
        seen.add(cat)
        try:
            for f in members(cat, "file"):
                files.setdefault(f, cat)
            if depth < MAX_DEPTH:
                frontier += [(c, depth + 1) for c in members(cat, "subcat")]
        except httpx.HTTPError as exc:
            print("skip", cat, exc)
    print(f"{len(seen)} categories, {len(files)} files")
    return files


def details(titles: list[str]) -> list[dict]:
    out = []
    for i in range(0, len(titles), 50):
        d = api({
            "action": "query", "titles": "|".join(titles[i:i + 50]),
            "prop": "imageinfo|coordinates", "iiprop": "url|size|extmetadata", "iiurlwidth": 640,
            "iiextmetadatafilter": "LicenseShortName|Artist|ImageDescription",
        })
        out += d["query"]["pages"]
        time.sleep(0.5)
    return out


def main() -> None:
    found = crawl()
    scenes = []
    for p in details(list(found)):
        info = (p.get("imageinfo") or [{}])[0]
        title = p.get("title", "")
        text = f"{title} {found.get(title, '')}"
        if not is_equirectangular(info.get("width", 0), info.get("height", 0), text):
            continue
        meta = info.get("extmetadata") or {}
        coords = (p.get("coordinates") or [{}])[0]
        name = re.sub(r"^File:|\.(jpe?g|png|tiff?)$", "", title, flags=re.I)
        name = re.sub(r"\s*\(?360(°| degree)?\)?\s*(panorama|view|photo ?sphere)?", " ", name, flags=re.I)
        scenes.append({
            "id": f"commons:{p['pageid']}",
            "name": re.sub(r"\s+", " ", name.replace("_", " ")).strip(" -,"),
            "category": found.get(title, "").removeprefix("Category:"),
            "panorama_url": info["url"],
            "preview_url": info.get("thumburl") or info["url"],
            "width": info["width"],
            "lat": coords.get("lat"),
            "lng": coords.get("lon"),
            "description": TAG.sub("", (meta.get("ImageDescription") or {}).get("value", ""))[:300],
            "attribution": f"{TAG.sub('', (meta.get('Artist') or {}).get('value', '')).strip() or 'Unknown author'}, "
                           f"{(meta.get('LicenseShortName') or {}).get('value', 'see file page')}, via Wikimedia Commons",
            "file_page": info.get("descriptionurl"),
        })
    scenes.sort(key=lambda s: s["name"])
    OUT.write_text(json.dumps(scenes, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {len(scenes)} verified panoramas to {OUT}")


if __name__ == "__main__":
    main()
