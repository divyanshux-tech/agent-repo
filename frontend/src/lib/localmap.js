/* Local insights: free, keyless map data.
   - Overpass (OpenStreetMap) for "what's around": food, stays, ATMs, pharmacies, fuel, toilets, stations…
   - OSRM's public demo server for driving routes with turn-by-turn steps
   - OSM / Esri / OpenTopoMap tiles
   Overpass rate-limits hard, so requests are cached, spaced out and cancellable. */

export const TILES = [
  { id: 'standard', name: 'Night map', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', max: 19, dark: true,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' },
  { id: 'light', name: 'Day map', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', max: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' },
  { id: 'satellite', name: 'Satellite', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', max: 19,
    attribution: 'Tiles © Esri — Esri, Maxar, Earthstar Geographics' },
  { id: 'terrain', name: 'Terrain', url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', max: 17,
    attribution: '© OpenStreetMap contributors, SRTM · © <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)' },
];

export const CATEGORIES = [
  { id: 'eat', label: 'Eat', color: '#E8845C', q: ['nwr["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]', 'nwr["shop"="bakery"]'], kind: (t) => t.cuisine || t.amenity },
  { id: 'stay', label: 'Stay', color: '#5FB3B3', q: ['nwr["tourism"~"^(hotel|guest_house|hostel|motel|apartment)$"]'], kind: (t) => t.tourism },
  { id: 'money', label: 'ATMs & banks', color: '#9DB4FF', q: ['nwr["amenity"~"^(atm|bank|bureau_de_change)$"]'], kind: (t) => t.amenity },
  { id: 'health', label: 'Pharmacy & hospital', color: '#FF6B8B', q: ['nwr["amenity"~"^(pharmacy|hospital|clinic|doctors)$"]'], kind: (t) => t.amenity },
  { id: 'fuel', label: 'Petrol & EV', color: '#E6C14E', q: ['nwr["amenity"="fuel"]', 'nwr["amenity"="charging_station"]'], kind: (t) => (t.amenity === 'fuel' ? 'petrol pump' : 'EV charging') },
  { id: 'toilets', label: 'Toilets', color: '#7ED38B', q: ['nwr["amenity"="toilets"]'], kind: () => 'public toilet' },
  { id: 'rail', label: 'Rail & metro', color: '#C792EA', q: ['nwr["railway"~"^(station|halt)$"]'], kind: (t) => (t.station === 'subway' || t.subway === 'yes' ? 'metro station' : 'railway station') },
  { id: 'bus', label: 'Bus stands', color: '#7FA7FF', q: ['nwr["amenity"="bus_station"]', 'nwr["highway"="bus_stop"]["name"]'], kind: (t) => (t.amenity === 'bus_station' ? 'bus stand' : 'bus stop') },
  { id: 'police', label: 'Police', color: '#7FA7FF', q: ['nwr["amenity"="police"]'], kind: () => 'police' },
  { id: 'worship', label: 'Temples & shrines', color: '#E6F58A', q: ['nwr["amenity"="place_of_worship"]["name"]'], kind: (t) => t.religion || 'place of worship' },
  { id: 'viewpoint', label: 'Viewpoints', color: '#D7EE4E', q: ['nwr["tourism"="viewpoint"]', 'nwr["natural"="peak"]["name"]'], kind: (t) => (t.natural === 'peak' ? 'peak' : 'viewpoint') },
  { id: 'museum', label: 'Museums', color: '#E58A62', q: ['nwr["tourism"~"^(museum|gallery)$"]'], kind: (t) => t.tourism },
];

export const LAYERS = [
  { id: 'gems', label: 'Hidden gems', color: '#126B63' },
  { id: 'tours', label: '360° tours', color: '#D7EE4E' },
  { id: 'places', label: 'Destinations', color: '#D9693F' },
];

export const km = (a, b) => {
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
};
export const fmtKm = (d) => (d < 1 ? `${Math.round(d * 1000)} m` : d < 10 ? `${d.toFixed(1)} km` : `${Math.round(d)} km`);
export const fmtDur = (s) => {
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
};
export const coords = (lat, lon) => (lat == null ? '' : `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`);
const humanise = (s) => String(s || '').replace(/_/g, ' ').replace(/;.*/, '');

/* ── Overpass ── */
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const cache = new Map();
let last = 0;

export async function nearby(catId, lat, lon, radius, signal) {
  const cat = CATEGORIES.find((c) => c.id === catId);
  if (!cat) return [];
  const key = `${catId}|${lat.toFixed(2)}|${lon.toFixed(2)}|${Math.round(radius / 500)}`;
  if (cache.has(key)) return cache.get(key);
  const around = `(around:${Math.round(radius)},${lat.toFixed(5)},${lon.toFixed(5)})`;
  const query = `[out:json][timeout:25];(${cat.q.map((f) => `${f}${around};`).join('')});out center 80;`;
  const wait = 1200 - (Date.now() - last);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  let lastErr;
  for (const url of ENDPOINTS) {
    last = Date.now();
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), signal });
      if (res.status === 429 || res.status === 504) { lastErr = new Error('busy'); continue; }
      if (!res.ok) { lastErr = new Error(`overpass ${res.status}`); continue; }
      const j = await res.json();
      const seen = new Set();
      const out = (j.elements || []).map((e) => {
        const t = e.tags || {};
        const la = e.lat ?? e.center?.lat; const lo = e.lon ?? e.center?.lon;
        if (la == null) return null;
        const name = t.name || t['name:en'] || t.brand || t.operator;
        return {
          id: `osm:${e.type}/${e.id}`, layer: 'osm', cat: cat.id, color: cat.color, lat: la, lon: lo,
          name: name || humanise(cat.kind(t)) || cat.label, unnamed: !name, kind: humanise(cat.kind(t)),
          hours: t.opening_hours, phone: t.phone || t['contact:phone'], web: t.website || t['contact:website'],
          addr: [t['addr:housenumber'], t['addr:street'], t['addr:city']].filter(Boolean).join(', '), cuisine: humanise(t.cuisine),
          osm: `https://www.openstreetmap.org/${e.type}/${e.id}`,
        };
      }).filter((p) => {
        if (!p) return false;
        const k = `${p.name}|${p.lat.toFixed(4)}|${p.lon.toFixed(4)}`;
        if (seen.has(k)) return false; seen.add(k); return true;
      });
      cache.set(key, out);
      return out;
    } catch (e) {
      if (signal?.aborted) throw e;
      lastErr = e;
    }
  }
  throw lastErr || new Error('overpass');
}

/* ── OSRM ── */
const TURN = { left: 'left', right: 'right', 'slight left': 'slightly left', 'slight right': 'slightly right', 'sharp left': 'sharp left', 'sharp right': 'sharp right', straight: 'straight', uturn: 'a U-turn' };
function stepText(s) {
  const m = s.maneuver || {}; const road = s.name ? ` onto ${s.name}` : '';
  const dir = TURN[m.modifier] || '';
  switch (m.type) {
    case 'depart': return `Start${s.name ? ` on ${s.name}` : ''}`;
    case 'arrive': return 'Arrive at the stop';
    case 'turn': return m.modifier === 'straight' ? `Continue straight${road}` : `Turn ${dir}${road}`;
    case 'new name': case 'continue': return `Continue${s.name ? ` on ${s.name}` : ''}`;
    case 'merge': return `Merge${road}`;
    case 'on ramp': return `Take the ramp${road}`;
    case 'off ramp': return `Take the exit${road}`;
    case 'fork': return `Keep ${dir || 'ahead'} at the fork${road}`;
    case 'end of road': return `At the end of the road, turn ${dir}${road}`;
    case 'roundabout': case 'rotary': return `At the roundabout, take exit ${m.exit || 1}${road}`;
    default: return dir ? `Go ${dir}${road}` : `Continue${road}`;
  }
}

export async function route(stops, signal) {
  const path = stops.map((s) => `${s.lon.toFixed(5)},${s.lat.toFixed(5)}`).join(';');
  const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson&steps=true`, { signal });
  if (!res.ok) throw new Error(`osrm ${res.status}`);
  const j = await res.json();
  const r = j.routes?.[0];
  if (!r) throw new Error('no route');
  return {
    km: r.distance / 1000, seconds: r.duration,
    line: r.geometry.coordinates.map(([lo, la]) => [la, lo]),
    legs: r.legs.map((l) => ({ km: l.distance / 1000, seconds: l.duration })),
    steps: r.legs.flatMap((l, li) => l.steps.map((s) => ({ leg: li, text: stepText(s), m: s.distance }))).filter((s) => s.m > 0 || s.text.startsWith('Arrive')),
  };
}

export const googleDirections = (stops) =>
  `https://www.google.com/maps/dir/${stops.map((s) => `${s.lat},${s.lon}`).join('/')}`;

/* ── simple pixel-grid clustering ── */
export function cluster(map, points, cell = 56) {
  const buckets = new Map();
  for (const p of points) {
    const pt = map.latLngToLayerPoint([p.lat, p.lon]);
    const k = `${Math.floor(pt.x / cell)}|${Math.floor(pt.y / cell)}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(p);
  }
  return [...buckets.values()];
}
