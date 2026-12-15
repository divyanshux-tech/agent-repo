"""
Build data/knowledge_graph.json — a travel knowledge graph of India from
Wikidata (CC0): monuments, heritage sites, beaches, hill stations, temples and
other places of worship, forts, palaces, mountains, passes, rivers, lakes,
waterfalls, national parks, sanctuaries, gardens, caves, museums, plus
railway stations with their codes.

Nodes:  {id, name, name_hi, type, state, district, lat, lon, popularity, image, wiki, station_code}
Edges are implicit and computed at load time (place → state, district,
nearest stations, places nearby), so the file stays small.

    cd backend && python scripts/build_knowledge_graph.py
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services.providers.base import USER_AGENT  # noqa: E402

SPARQL = "https://query.wikidata.org/sparql"
OUT = Path(__file__).resolve().parents[1] / "data" / "knowledge_graph.json"

# type → (selector, max nodes kept, min sitelinks)
CATEGORIES = {
    "unesco_site":     ("?i wdt:P1435 wd:Q9259 .", 80, 0),
    "monument":        ("?i wdt:P31/wdt:P279* wd:Q4989906 .", 600, 2),
    "fort":            ("?i wdt:P31/wdt:P279* wd:Q1785071 .", 400, 1),
    "palace":          ("?i wdt:P31/wdt:P279* wd:Q16560 .", 250, 1),
    "hindu_temple":    ("?i wdt:P31/wdt:P279* wd:Q842402 .", 900, 2),
    "mosque":          ("?i wdt:P31/wdt:P279* wd:Q32815 .", 250, 2),
    "gurdwara":        ("?i wdt:P31/wdt:P279* wd:Q337986 .", 120, 1),
    "church":          ("?i wdt:P31/wdt:P279* wd:Q16970 .", 200, 2),
    "buddhist_site":   ("?i wdt:P31/wdt:P279* wd:Q5393308 .", 200, 1),
    "stepwell":        ("?i wdt:P31/wdt:P279* wd:Q1473950 .", 80, 0),
    "museum":          ("?i wdt:P31/wdt:P279* wd:Q33506 .", 350, 2),
    "beach":           ("?i wdt:P31/wdt:P279* wd:Q40080 .", 200, 0),
    "hill_station":    ("?i wdt:P31/wdt:P279* wd:Q2393184 .", 200, 0),
    "mountain":        ("?i wdt:P31/wdt:P279* wd:Q8502 .", 500, 3),
    "mountain_pass":   ("?i wdt:P31/wdt:P279* wd:Q133056 .", 150, 1),
    "glacier":         ("?i wdt:P31/wdt:P279* wd:Q35666 .", 80, 1),
    "trek":            ("?i wdt:P31/wdt:P279* wd:Q2143825 .", 80, 0),
    "river":           ("?i wdt:P31/wdt:P279* wd:Q4022 .", 400, 4),
    "lake":            ("?i wdt:P31/wdt:P279* wd:Q23397 .", 400, 2),
    "waterfall":       ("?i wdt:P31/wdt:P279* wd:Q34038 .", 300, 1),
    "dam":             ("?i wdt:P31/wdt:P279* wd:Q12323 .", 150, 3),
    "island":          ("?i wdt:P31/wdt:P279* wd:Q23442 .", 150, 2),
    "national_park":   ("?i wdt:P31/wdt:P279* wd:Q46169 .", 150, 0),
    "wildlife_sanctuary": ("?i wdt:P31/wdt:P279* wd:Q1377575 .", 300, 1),
    "garden":          ("?i wdt:P31/wdt:P279* wd:Q1107656 .", 200, 1),
    "cave":            ("?i wdt:P31/wdt:P279* wd:Q35509 .", 150, 1),
    "railway_station": ("?i wdt:P31/wdt:P279* wd:Q55488 . ?i wdt:P296 ?code .", 4000, 1),
}

QUERY = """
SELECT ?i ?label ?hi ?coord ?sl ?state ?district ?image ?wiki ?code WHERE {{
  {{
    SELECT DISTINCT ?i ?sl WHERE {{
      {selector}
      ?i wdt:P17 wd:Q668 ; wdt:P625 [] ; wikibase:sitelinks ?sl .
      FILTER(?sl >= {min_sl})
    }} ORDER BY DESC(?sl) LIMIT {limit}
  }}
  ?i wdt:P625 ?coord .
  ?i rdfs:label ?label FILTER(LANG(?label) = "en")
  OPTIONAL {{ ?i rdfs:label ?hi FILTER(LANG(?hi) = "hi") }}
  OPTIONAL {{ ?i wdt:P131/wdt:P131?/wdt:P131?/wdt:P131? ?s . ?s wdt:P31 ?st . VALUES ?st {{ wd:Q131541 wd:Q467745 }}
             ?s rdfs:label ?state FILTER(LANG(?state) = "en") }}
  OPTIONAL {{ ?i wdt:P131/wdt:P131?/wdt:P131? ?d . ?d wdt:P31 wd:Q1149652 . ?d rdfs:label ?district FILTER(LANG(?district) = "en") }}
  OPTIONAL {{ ?i wdt:P18 ?image }}
  OPTIONAL {{ ?wiki schema:about ?i ; schema:isPartOf <https://en.wikipedia.org/> }}
  OPTIONAL {{ ?i wdt:P296 ?code }}
}}
"""

client = httpx.Client(headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json"}, timeout=120)


def run(query: str) -> list[dict]:
    for attempt in range(2):
        try:
            r = client.post(SPARQL, data={"query": query})
            if r.status_code == 200:
                return r.json()["results"]["bindings"]
            print("  sparql", r.status_code, "retrying")
        except httpx.HTTPError as exc:
            print("  sparql", type(exc).__name__, "retrying")
        time.sleep(5 * (attempt + 1))
    return []


def val(row: dict, key: str):
    return row.get(key, {}).get("value")


def main() -> None:
    nodes: dict[str, dict] = {}
    for kind, (selector, limit, min_sl) in CATEGORIES.items():
        rows = run(QUERY.format(selector=selector, limit=limit, min_sl=min_sl))
        added = 0
        for r in rows:
            qid = val(r, "i").rsplit("/", 1)[-1]
            lon, lat = val(r, "coord").removeprefix("Point(").rstrip(")").split()[:2]
            node = nodes.get(qid)
            if node is None:
                node = nodes[qid] = {
                    "id": qid, "name": val(r, "label"), "name_hi": val(r, "hi"), "types": [kind],
                    "state": val(r, "state"), "district": val(r, "district"),
                    "lat": round(float(lat), 5), "lon": round(float(lon), 5),
                    "popularity": int(val(r, "sl") or 0),
                    "image": val(r, "image"), "wiki": val(r, "wiki"), "station_code": val(r, "code"),
                }
                added += 1
            elif kind not in node["types"]:
                node["types"].append(kind)
            node["state"] = node["state"] or val(r, "state")
            node["district"] = node["district"] or val(r, "district")
        print(f"{kind:20} {len(rows):5} rows, {added:4} new")
        time.sleep(2)
    data = sorted(nodes.values(), key=lambda n: -n["popularity"])
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {len(data)} nodes to {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
