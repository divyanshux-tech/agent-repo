import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search, X, Layers, Plus, Minus, LocateFixed, Compass, Expand, Route as RouteIcon, ArrowUp, ArrowDown, Trash2,
  Navigation, MapPin, ListOrdered, PanelLeftClose, PanelLeftOpen, Gem, Play, Landmark, Clock, Phone, Globe2,
  ExternalLink, ChevronDown, Loader2, Rotate3d,
} from 'lucide-react';
import { PageShell } from '../../components/explore/ui';
import { loadLeaflet } from '../../components/results/MiniMap';
import { API_URL } from '../../lib/api';
import { suggest } from '../../lib/streetview';
import { DESTINATIONS, linkTo } from '../../data/india';
import {
  TILES, CATEGORIES, LAYERS, km, fmtKm, fmtDur, coords, nearby, route as osrmRoute, googleDirections, cluster,
} from '../../lib/localmap';
import { cn } from '../../utils/cn';

/* /local-insights — one map of India with everything Safar curates (hidden gems, 360° tours, destinations),
   live "what's around" from OpenStreetMap (food, ATMs, pharmacies, stations…), and a multi-stop route
   planner with turn-by-turn directions from OSRM. All free and keyless. */

const INDIA = { lat: 22.6, lon: 80.2, zoom: 5 };
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LAYER_TAG = { gems: 'Hidden gem', tours: '360° tour', places: 'Destination' };
const LAYER_COLOR = Object.fromEntries(LAYERS.map((l) => [l.id, l.color]));

const STYLE = `
.safar-night { filter: invert(1) hue-rotate(185deg) brightness(.78) contrast(1.05) saturate(.35) sepia(.25); }
.safar-map .leaflet-container { background:#0B1610; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }
.safar-map .leaflet-control-attribution { background: rgba(11,22,16,.7); color: rgba(255,255,255,.55); font-size: 10px; }
.safar-map .leaflet-control-attribution a { color: rgba(215,238,78,.8); }
.safar-pin { display:grid; place-items:center; border-radius:999px; border:1.5px solid rgba(255,255,255,.85);
  box-shadow:0 0 0 4px rgba(11,22,16,.35), 0 6px 18px rgba(0,0,0,.45); transition: transform .2s; color:#0B1610; }
.safar-pin:hover, .safar-pin.on { transform: scale(1.25); }
.safar-cluster { display:grid; place-items:center; border-radius:999px; background:rgba(17,33,23,.9); color:#E6F58A;
  border:1.5px solid rgba(215,238,78,.55); font: 600 12px 'Plus Jakarta Sans', sans-serif; box-shadow:0 0 0 6px rgba(215,238,78,.12); }
.safar-stop { display:grid; place-items:center; width:30px; height:30px; border-radius:999px; background:#D7EE4E; color:#0B1610;
  font: 700 13px 'Plus Jakarta Sans', sans-serif; border:2px solid #0B1610; box-shadow:0 0 0 5px rgba(215,238,78,.25); }
.safar-me { width:16px; height:16px; border-radius:999px; background:#fff; border:3px solid #D7EE4E; box-shadow:0 0 0 8px rgba(215,238,78,.25); }
`;

const GLYPH = {
  gems: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M6 3h12l4 6-10 13L2 9Z"/></svg>',
  tours: '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>',
  places: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6"/></svg>',
};

const destLink = (p) => {
  if (p.layer !== 'places') return p.link;
  const d = DESTINATIONS.find((x) => x.name.toLowerCase() === p.name.toLowerCase());
  return d ? linkTo.dest(d) : `/plan-trip?to=${encodeURIComponent(p.name)}`;
};

export default function LocalInsightsPage() {
  const [params] = useSearchParams();
  const hostRef = useRef(null);
  const shellRef = useRef(null);
  const mapRef = useRef(null);
  const LRef = useRef(null);
  const tileRef = useRef(null);
  const markersRef = useRef(null);
  const routeRef = useRef(null);
  const meRef = useRef(null);

  const [ready, setReady] = useState(false);
  const [points, setPoints] = useState([]);
  const [layersOn, setLayersOn] = useState({ gems: true, tours: true, places: true });
  const [tile, setTile] = useState('standard');
  const [layerMenu, setLayerMenu] = useState(false);
  const [center, setCenter] = useState({ lat: INDIA.lat, lon: INDIA.lon });
  const [zoom, setZoom] = useState(INDIA.zoom);
  const [me, setMe] = useState(null);
  const [region, setRegion] = useState('');
  const [cat, setCat] = useState(params.get('cat') || '');
  const [osm, setOsm] = useState({ loading: false, items: [], error: '' });
  const [selected, setSelected] = useState(null);
  const [panel, setPanel] = useState(true);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState([]);
  const [stops, setStops] = useState([]);
  const [routeOpen, setRouteOpen] = useState(false);
  const [trip, setTrip] = useState(null);
  const [routing, setRouting] = useState('');
  const [showSteps, setShowSteps] = useState(true);
  const [tick, setTick] = useState(0); // bumps on every map move, to re-cluster

  const origin = me || center;
  const states = useMemo(() => [...new Set(points.map((p) => p.state).filter(Boolean))].sort(), [points]);
  const curated = useMemo(() => points
    .filter((p) => layersOn[p.layer] && (!region || p.state === region))
    .map((p) => ({ ...p, d: km(origin, p) }))
    .sort((a, b) => a.d - b.d), [points, layersOn, region, origin]);
  const shownOsm = useMemo(() => osm.items.map((p) => ({ ...p, d: km(origin, p) })).sort((a, b) => a.d - b.d), [osm.items, origin]);

  /* ── map setup ── */
  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then((L) => {
      if (cancelled || !hostRef.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(hostRef.current, { zoomControl: false, attributionControl: true, minZoom: 4, worldCopyJump: true })
        .setView([INDIA.lat, INDIA.lon], INDIA.zoom);
      mapRef.current = map;
      markersRef.current = L.layerGroup().addTo(map);
      const sync = () => { const c = map.getCenter(); setCenter({ lat: c.lat, lon: c.lng }); setZoom(map.getZoom()); setTick((t) => t + 1); };
      map.on('moveend zoomend', sync);
      map.on('click', (e) => {
        if (!routeRef.current?.planning) return;
        setStops((s) => [...s, { id: `pin:${Date.now()}`, name: `Dropped pin`, lat: e.latlng.lat, lon: e.latlng.lng }]);
      });
      setReady(true);
    }).catch(() => {});
    fetch(`${API_URL}/api/v2/guide/map-points`).then((r) => r.json()).then((j) => !cancelled && setPoints(j.points || [])).catch(() => {});
    return () => { cancelled = true; mapRef.current?.remove(); mapRef.current = null; };
  }, []);

  // remember whether taps should drop route stops (read inside the Leaflet handler)
  useEffect(() => { routeRef.current = { ...(routeRef.current || {}), planning: routeOpen }; }, [routeOpen]);

  /* base tiles */
  useEffect(() => {
    const L = LRef.current; const map = mapRef.current;
    if (!ready || !L) return;
    const t = TILES.find((x) => x.id === tile) || TILES[0];
    tileRef.current?.remove();
    tileRef.current = L.tileLayer(t.url, { maxZoom: t.max, attribution: t.attribution, subdomains: 'abc', className: t.dark ? 'safar-night' : '' }).addTo(map);
  }, [ready, tile]);

  /* markers: curated + live OSM, clustered by screen grid; route stops on top */
  useEffect(() => {
    const L = LRef.current; const map = mapRef.current; const group = markersRef.current;
    if (!ready || !L || !group) return;
    group.clearLayers();
    const all = [...curated, ...shownOsm];
    const bounds = map.getBounds().pad(0.3);
    const visible = all.filter((p) => bounds.contains([p.lat, p.lon]));
    const cells = map.getZoom() >= 13 ? visible.map((p) => [p]) : cluster(map, visible);
    for (const c of cells) {
      if (c.length > 1) {
        const lat = c.reduce((s, p) => s + p.lat, 0) / c.length; const lon = c.reduce((s, p) => s + p.lon, 0) / c.length;
        const size = c.length > 20 ? 46 : c.length > 6 ? 40 : 34;
        L.marker([lat, lon], { icon: L.divIcon({ className: '', html: `<div class="safar-cluster" style="width:${size}px;height:${size}px">${c.length}</div>`, iconSize: [size, size] }) })
          .on('click', () => map.flyToBounds(L.latLngBounds(c.map((p) => [p.lat, p.lon])).pad(0.4), { duration: 0.8, maxZoom: 14 }))
          .addTo(group);
        continue;
      }
      const p = c[0];
      const osmPin = p.layer === 'osm';
      const color = osmPin ? p.color : LAYER_COLOR[p.layer];
      const s = osmPin ? 16 : 26;
      const on = selected?.id === p.id;
      L.marker([p.lat, p.lon], {
        title: p.name, riseOnHover: true,
        icon: L.divIcon({ className: '', iconSize: [s, s],
          html: `<div class="safar-pin${on ? ' on' : ''}" style="width:${s}px;height:${s}px;background:${color}">${osmPin ? '' : GLYPH[p.layer]}</div>` }),
      }).on('click', () => { setSelected(p); setPanel(true); }).addTo(group);
    }
    stops.forEach((s, i) => {
      L.marker([s.lat, s.lon], { zIndexOffset: 1000, icon: L.divIcon({ className: '', html: `<div class="safar-stop">${LETTERS[i] || '•'}</div>`, iconSize: [30, 30] }) }).addTo(group);
    });
    if (trip?.line) L.polyline(trip.line, { color: '#D7EE4E', weight: 5, opacity: 0.9 }).addTo(group);
  }, [ready, curated, shownOsm, selected, stops, trip, tick]);

  /* my location dot */
  useEffect(() => {
    const L = LRef.current; const map = mapRef.current;
    if (!ready || !L) return;
    meRef.current?.remove();
    if (me) meRef.current = L.marker([me.lat, me.lon], { zIndexOffset: 2000, icon: L.divIcon({ className: '', html: '<div class="safar-me"></div>', iconSize: [16, 16] }) }).addTo(map);
  }, [ready, me]);

  /* live nearby from Overpass when a category is picked (or the map moves while one is picked) */
  const lastQuery = useRef('');
  useEffect(() => {
    if (!cat) { setOsm({ loading: false, items: [], error: '' }); return undefined; }
    if (zoom < 11) { setOsm({ loading: false, items: [], error: 'zoom' }); return undefined; }
    const radius = zoom >= 15 ? 1200 : zoom >= 13 ? 2500 : 5000;
    const key = `${cat}|${center.lat.toFixed(2)}|${center.lon.toFixed(2)}|${radius}`;
    if (key === lastQuery.current) return undefined;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      lastQuery.current = key;
      setOsm((o) => ({ ...o, loading: true, error: '' }));
      nearby(cat, center.lat, center.lon, radius, ctrl.signal)
        .then((items) => setOsm({ loading: false, items, error: items.length ? '' : 'none' }))
        .catch(() => { if (!ctrl.signal.aborted) { lastQuery.current = ''; setOsm({ loading: false, items: [], error: 'busy' }); } });
    }, 500);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [cat, center.lat, center.lon, zoom]);

  /* route through the stops */
  useEffect(() => {
    if (stops.length < 2) { setTrip(null); setRouting(''); return undefined; }
    const ctrl = new AbortController();
    setRouting('loading');
    osrmRoute(stops, ctrl.signal).then((r) => { setTrip(r); setRouting(''); })
      .catch(() => { if (!ctrl.signal.aborted) { setTrip(null); setRouting('failed'); } });
    return () => ctrl.abort();
  }, [stops]);
  useEffect(() => {
    if (trip?.line && mapRef.current && LRef.current) mapRef.current.flyToBounds(LRef.current.latLngBounds(trip.line).pad(0.15), { duration: 0.9 });
  }, [trip]);

  /* search box */
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return undefined; }
    const ctrl = new AbortController();
    const local = points.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 4);
    setHits(local.map((p) => ({ ...p, curated: true })));
    const t = setTimeout(() => suggest(q, ctrl.signal)
      .then((h) => setHits([...local.map((p) => ({ ...p, curated: true })), ...h.map((x) => ({ ...x, lon: x.lng, id: `geo:${x.lat},${x.lng}` }))].slice(0, 8)))
      .catch(() => {}), 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, points]);

  const flyTo = useCallback((p, z = 14) => mapRef.current?.flyTo([p.lat, p.lon], z, { duration: 1.1 }), []);
  const pick = (h) => {
    setQ(''); setHits([]);
    if (h.curated) { setSelected(h); flyTo(h, 12); } else { flyTo(h, 14); setSelected({ ...h, layer: 'search', name: h.name, region: h.region }); }
  };
  useEffect(() => { // ?q=Hampi from the agents and other pages
    const want = params.get('q');
    if (!want || !ready) return;
    const p = points.find((x) => x.name.toLowerCase() === want.toLowerCase());
    if (p) { setSelected(p); flyTo(p, 12); return; }
    suggest(want).then(([h]) => h && pick({ ...h, lon: h.lng })).catch(() => {});
  }, [ready, points.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const locate = () => navigator.geolocation?.getCurrentPosition(
    (pos) => { const p = { lat: pos.coords.latitude, lon: pos.coords.longitude }; setMe(p); flyTo(p, 13); },
    () => {}, { enableHighAccuracy: true, timeout: 10000 });
  const addStop = (p) => { setStops((s) => (s.some((x) => x.id === p.id) ? s : [...s, { id: p.id, name: p.name, lat: p.lat, lon: p.lon }])); setRouteOpen(true); };
  const directions = (p) => {
    setRouteOpen(true);
    if (me) setStops([{ id: 'me', name: 'My location', lat: me.lat, lon: me.lon }, { id: p.id, name: p.name, lat: p.lat, lon: p.lon }]);
    else {
      navigator.geolocation?.getCurrentPosition((pos) => {
        const m = { lat: pos.coords.latitude, lon: pos.coords.longitude }; setMe(m);
        setStops([{ id: 'me', name: 'My location', lat: m.lat, lon: m.lon }, { id: p.id, name: p.name, lat: p.lat, lon: p.lon }]);
      }, () => setStops((s) => [...s.filter((x) => x.id !== p.id), { id: p.id, name: p.name, lat: p.lat, lon: p.lon }]), { timeout: 10000 });
    }
  };
  const move = (i, d) => setStops((s) => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen?.() : shellRef.current?.requestFullscreen?.());
  useEffect(() => { const t = setTimeout(() => mapRef.current?.invalidateSize(), 250); return () => clearTimeout(t); }, [panel, routeOpen]);

  const list = cat ? shownOsm : curated;
  const catInfo = CATEGORIES.find((c) => c.id === cat);

  return (
    <PageShell search={false}>
      <style>{STYLE}</style>
      <section ref={shellRef} className="safar-map relative isolate h-[calc(100svh-4.25rem)] min-h-[640px] overflow-hidden bg-pine-950 text-white">
        <div ref={hostRef} className="absolute inset-0 z-0" />
        {!ready && <div className="absolute inset-0 grid place-items-center text-[13px] text-white/50"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Loading the map…</div>}

        {/* ── left: search, categories, results / place sheet ── */}
        <div className={cn('absolute bottom-4 left-4 top-4 z-10 flex w-[min(400px,calc(100%-2rem))] flex-col gap-3 transition-transform duration-300', !panel && '-translate-x-[calc(100%+1rem)]')}>
          <div className="relative flex items-center gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-full border border-white/10 bg-pine-950/85 px-4 py-3 shadow-lift backdrop-blur-xl focus-within:border-zest-400/50">
              <Search className="h-4 w-4 text-zest-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a place across India" aria-label="Search a place"
                className="min-w-0 flex-1 bg-transparent text-[14px] font-light outline-none placeholder:text-white/40" />
              {q && <button onClick={() => setQ('')} aria-label="Clear"><X className="h-4 w-4 text-white/50" /></button>}
            </div>
            {hits.length > 0 && (
              <ul className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-white/10 bg-pine-900/95 py-1 shadow-lift backdrop-blur-xl">
                {hits.map((h) => (
                  <li key={h.id}><button onClick={() => pick(h)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/[0.06]">
                    {h.curated ? <Gem className="h-4 w-4 shrink-0" style={{ color: LAYER_COLOR[h.layer] }} /> : <MapPin className="h-4 w-4 shrink-0 text-white/50" />}
                    <span className="min-w-0"><span className="block truncate text-[13.5px]">{h.name}</span>
                      <span className="block truncate text-[11px] text-white/45">{h.curated ? `${LAYER_TAG[h.layer]} · ${h.region}` : h.region}</span></span>
                  </button></li>
                ))}
              </ul>
            )}
          </div>

          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {CATEGORIES.map((c) => (
              <button key={c.id} onClick={() => { setCat(cat === c.id ? '' : c.id); setSelected(null); }}
                className={cn('flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12.5px] backdrop-blur-xl transition',
                  cat === c.id ? 'border-zest-400 bg-zest-400 text-pine-950' : 'border-white/10 bg-pine-950/80 text-white/80 hover:text-white')}>
                <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />{c.label}
              </button>
            ))}
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[24px] border border-white/10 bg-pine-950/85 shadow-lift backdrop-blur-xl">
            {selected ? (
              <PlaceSheet p={selected} origin={origin} hasMe={Boolean(me)} onClose={() => setSelected(null)} onAdd={() => addStop(selected)} onDirections={() => directions(selected)} />
            ) : (
              <>
                <div className="border-b border-white/[0.06] px-5 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-mono text-[10.5px] tracking-[0.12em] text-zest-300"><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-zest-400 align-middle" />{coords(origin.lat, origin.lon)}</p>
                    {!cat && (
                      <div className="relative">
                        <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region"
                          className="appearance-none rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-3 pr-7 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/75 outline-none">
                          <option value="" className="bg-pine-900">All regions</option>
                          {states.map((s) => <option key={s} value={s} className="bg-pine-900">{s}</option>)}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-white/50" />
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white/45">
                    {cat ? `${catInfo?.label} · OpenStreetMap live · ${shownOsm.length} found` : `${curated.length} Safar places · nearest ${me ? 'to you' : 'to the map centre'}`}
                  </p>
                </div>
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
                  {cat && osm.loading && <p className="flex items-center gap-2 p-4 text-[13px] text-white/60"><Loader2 className="h-4 w-4 animate-spin" />Looking around this part of the map…</p>}
                  {cat && osm.error === 'zoom' && <Note>Zoom into a town or city (or search one) to see {catInfo?.label.toLowerCase()} around it.</Note>}
                  {cat && osm.error === 'busy' && <Note>OpenStreetMap is busy right now. Move the map a little to try again.</Note>}
                  {cat && osm.error === 'none' && <Note>Nothing mapped here yet. Try zooming out or another area.</Note>}
                  {!cat && !points.length && <p className="flex items-center gap-2 p-4 text-[13px] text-white/60"><Loader2 className="h-4 w-4 animate-spin" />Loading Safar places…</p>}
                  {list.slice(0, 60).map((p, i) => (
                    <div key={p.id} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 transition hover:border-zest-400/30">
                      <button onClick={() => { setSelected(p); flyTo(p, p.layer === 'osm' ? 17 : 12); }} className="flex w-full items-start gap-3 text-left">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border text-[11px] font-medium" style={{ borderColor: `${p.color || LAYER_COLOR[p.layer]}66`, color: p.color || LAYER_COLOR[p.layer] }}>{String(i + 1).padStart(2, '0')}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2"><span className="line-clamp-1 text-[14.5px] font-medium">{p.name}</span><span className="shrink-0 font-mono text-[11px] text-white/55">{fmtKm(p.d)}</span></span>
                          <span className="mt-1.5 inline-block rounded-full px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em]"
                            style={{ background: `${p.color || LAYER_COLOR[p.layer]}1f`, color: p.color || LAYER_COLOR[p.layer] }}>{p.layer === 'osm' ? p.kind : LAYER_TAG[p.layer]}</span>
                        </span>
                      </button>
                      <div className="mt-2.5 flex gap-2 pl-11">
                        <Mini onClick={() => directions(p)}><Navigation className="h-3 w-3" />Directions</Mini>
                        <Mini onClick={() => addStop(p)}><Plus className="h-3 w-3" />Add stop</Mini>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <button onClick={() => setPanel((v) => !v)} aria-label={panel ? 'Hide the list' : 'Show the list'}
          className={cn('absolute top-5 z-10 grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-pine-950/85 text-white/80 backdrop-blur-xl transition-all hover:text-white', panel ? 'left-[min(420px,calc(100%-3rem))]' : 'left-4')}>
          {panel ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
        </button>

        {/* ── right: map controls ── */}
        <div className={cn('absolute top-4 z-10 flex flex-col items-center gap-2 transition-all', routeOpen ? 'right-[min(392px,calc(100%-3.5rem))]' : 'right-4')}>
          <Ctl label="Route planner" active={routeOpen} onClick={() => setRouteOpen((v) => !v)}><RouteIcon className="h-4 w-4" /></Ctl>
          <div className="relative">
            <Ctl label="Map layers" active={layerMenu} onClick={() => setLayerMenu((v) => !v)}><Layers className="h-4 w-4" /></Ctl>
            {layerMenu && (
              <div className="absolute right-12 top-0 w-56 rounded-2xl border border-white/10 bg-pine-950/95 p-3 shadow-lift backdrop-blur-xl">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Base map</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {TILES.map((t) => (
                    <button key={t.id} onClick={() => setTile(t.id)} className={cn('rounded-xl px-2 py-2 text-[12px]', tile === t.id ? 'bg-zest-400 text-pine-950' : 'bg-white/[0.05] text-white/75 hover:text-white')}>{t.name}</button>
                  ))}
                </div>
                <p className="mb-2 mt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Safar layers</p>
                {LAYERS.map((l) => (
                  <label key={l.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1.5 text-[12.5px] text-white/80">
                    <input type="checkbox" checked={layersOn[l.id]} onChange={() => setLayersOn((s) => ({ ...s, [l.id]: !s[l.id] }))} className="accent-[#D7EE4E]" />
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} />{l.label}
                    <span className="ml-auto text-[11px] text-white/40">{points.filter((p) => p.layer === l.id).length}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col overflow-hidden rounded-full border border-white/10 bg-pine-950/85 backdrop-blur-xl">
            <button onClick={() => mapRef.current?.zoomIn()} aria-label="Zoom in" className="grid h-10 w-10 place-items-center text-white/80 hover:text-white"><Plus className="h-4 w-4" /></button>
            <button onClick={() => mapRef.current?.zoomOut()} aria-label="Zoom out" className="grid h-10 w-10 place-items-center border-t border-white/10 text-white/80 hover:text-white"><Minus className="h-4 w-4" /></button>
          </div>
          <Ctl label="My location" active={Boolean(me)} onClick={locate}><LocateFixed className="h-4 w-4" /></Ctl>
          <Ctl label="All of India" onClick={() => mapRef.current?.flyTo([INDIA.lat, INDIA.lon], INDIA.zoom, { duration: 1 })}><Compass className="h-4 w-4" /></Ctl>
          <Ctl label="Full screen" onClick={fullscreen}><Expand className="h-4 w-4" /></Ctl>
        </div>

        {/* ── right: route planner ── */}
        {routeOpen && (
          <RoutePanel stops={stops} trip={trip} routing={routing} showSteps={showSteps} setShowSteps={setShowSteps}
            onClose={() => setRouteOpen(false)} onMove={move} onRemove={(i) => setStops((s) => s.filter((_, j) => j !== i))}
            onClear={() => { setStops([]); setTrip(null); }}
            onStartHere={() => navigator.geolocation?.getCurrentPosition((pos) => {
              const m = { lat: pos.coords.latitude, lon: pos.coords.longitude }; setMe(m);
              setStops((s) => [{ id: 'me', name: 'My location', lat: m.lat, lon: m.lon }, ...s.filter((x) => x.id !== 'me')]);
            }, () => {}, { timeout: 10000 })} />
        )}

        <div className="pointer-events-none absolute bottom-5 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-3 rounded-full border border-white/10 bg-pine-950/80 px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/55 backdrop-blur-xl md:flex">
          <Compass className="h-3.5 w-3.5 text-zest-400" /> Local insights <span className="text-white/25">- - - -</span> OpenStreetMap · OSRM live
        </div>
      </section>
    </PageShell>
  );
}

const Note = ({ children }) => <p className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-4 text-[13px] font-light text-white/65">{children}</p>;
const Mini = ({ onClick, children }) => (
  <button onClick={onClick} className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/70 hover:border-zest-400/50 hover:text-zest-300">{children}</button>
);
const Ctl = ({ label, onClick, active, children }) => (
  <button onClick={onClick} aria-label={label} title={label}
    className={cn('grid h-10 w-10 place-items-center rounded-full border backdrop-blur-xl transition',
      active ? 'border-zest-400 bg-zest-400 text-pine-950' : 'border-white/10 bg-pine-950/85 text-white/80 hover:text-white')}>{children}</button>
);

function PlaceSheet({ p, origin, hasMe, onClose, onAdd, onDirections }) {
  const color = p.color || LAYER_COLOR[p.layer] || '#D7EE4E';
  const tag = p.layer === 'osm' ? p.kind : p.layer === 'search' ? 'Place' : LAYER_TAG[p.layer];
  const link = p.layer === 'osm' || p.layer === 'search' ? null : destLink(p);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {p.photo && <img src={p.photo} alt="" className="h-40 w-full object-cover" />}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em]" style={{ color }}><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ background: color }} />{tag}</p>
          <button onClick={onClose} aria-label="Close" className="text-white/50 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
        <h3 className="mt-2 font-display text-[26px] italic leading-tight">{p.name}</h3>
        <p className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-white/45">{coords(p.lat, p.lon)} · {fmtKm(km(origin, p))} {hasMe ? 'away' : 'from map centre'}</p>
        {p.about && <p className="mt-4 text-[13.5px] font-light leading-relaxed text-white/75">{p.about}</p>}
        <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-2xl border border-white/[0.08] text-[12.5px]">
          {[['Latitude', p.lat.toFixed(4)], ['Longitude', p.lon.toFixed(4)], [hasMe ? 'From you' : 'From centre', fmtKm(km(origin, p))], ['Type', tag || 'Place']].map(([k, v], i) => (
            <div key={k} className={cn('p-3', i % 2 && 'border-l border-white/[0.08]', i > 1 && 'border-t border-white/[0.08]')}>
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-white/40">{k}</p><p className="mt-1 capitalize text-white/85">{v}</p>
            </div>
          ))}
        </div>
        {(p.region || p.addr) && <p className="mt-4 flex items-center gap-2 text-[13px] text-white/75"><MapPin className="h-4 w-4 text-zest-400" />{p.addr || p.region}</p>}
        {p.hours && <p className="mt-2 flex items-center gap-2 text-[12.5px] text-white/65"><Clock className="h-4 w-4 text-zest-400" />{p.hours}</p>}
        {p.phone && <a href={`tel:${p.phone}`} className="mt-2 flex items-center gap-2 text-[12.5px] text-white/65 hover:text-white"><Phone className="h-4 w-4 text-zest-400" />{p.phone}</a>}
        {p.web && <a href={p.web.startsWith('http') ? p.web : `https://${p.web}`} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-2 text-[12.5px] text-white/65 hover:text-white"><Globe2 className="h-4 w-4 text-zest-400" />Website</a>}
        {p.best_time && <p className="mt-2 flex items-center gap-2 text-[12.5px] text-white/65"><Clock className="h-4 w-4 text-zest-400" />Best: {p.best_time}</p>}
        {(link || p.osm) && (
          <div className="mt-5 rounded-2xl border border-zest-400/20 bg-zest-400/[0.04] p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zest-300">{p.osm ? 'On OpenStreetMap' : 'On Safar'}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {p.layer === 'tours' && <Link to={link} className="flex items-center gap-1.5 rounded-full border border-zest-400/40 px-3.5 py-2 text-[12.5px] text-zest-300 hover:bg-zest-400/10"><Play className="h-3.5 w-3.5" />Open 360° tour</Link>}
              {p.layer === 'gems' && <Link to={link} className="flex items-center gap-1.5 rounded-full border border-zest-400/40 px-3.5 py-2 text-[12.5px] text-zest-300 hover:bg-zest-400/10"><Gem className="h-3.5 w-3.5" />Open the gem</Link>}
              {p.layer === 'places' && <Link to={link} className="flex items-center gap-1.5 rounded-full border border-zest-400/40 px-3.5 py-2 text-[12.5px] text-zest-300 hover:bg-zest-400/10"><Landmark className="h-3.5 w-3.5" />Things to do</Link>}
              {p.layer !== 'osm' && <Link to={`/360?mode=street&q=${encodeURIComponent(p.name)}`} className="flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-2 text-[12.5px] text-white/75 hover:text-white"><Rotate3d className="h-3.5 w-3.5" />Street view</Link>}
              {p.osm && <a href={p.osm} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-2 text-[12.5px] text-white/75 hover:text-white"><ExternalLink className="h-3.5 w-3.5" />View on OSM</a>}
            </div>
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-white/[0.06] p-3">
        <button onClick={onAdd} className="flex items-center justify-center gap-1.5 rounded-full border border-white/15 py-3 text-[13.5px] hover:bg-white/[0.05]"><Plus className="h-4 w-4" />Add to route</button>
        <button onClick={onDirections} className="flex items-center justify-center gap-1.5 rounded-full bg-zest-400 py-3 text-[13.5px] font-medium text-pine-950 hover:bg-zest-300"><Navigation className="h-4 w-4" />Directions</button>
      </div>
    </div>
  );
}

function RoutePanel({ stops, trip, routing, showSteps, setShowSteps, onClose, onMove, onRemove, onClear, onStartHere }) {
  return (
    <div className="absolute bottom-4 right-4 top-4 z-10 flex w-[min(370px,calc(100%-2rem))] flex-col overflow-hidden rounded-[24px] border border-white/10 bg-pine-950/90 shadow-lift backdrop-blur-xl">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.22em]"><span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-zest-400 align-middle" />Route planner</p>
        <button onClick={onClose} aria-label="Close" className="text-white/50 hover:text-white"><X className="h-4 w-4" /></button>
      </div>
      {!stops.length ? (
        <div className="grid flex-1 place-items-center p-8 text-center">
          <div>
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full border border-white/10 bg-white/[0.04]"><RouteIcon className="h-6 w-6 text-zest-300" /></span>
            <p className="mt-5 font-display text-[26px] italic">Build a trip</p>
            <p className="mt-2 text-[13.5px] font-light leading-relaxed text-white/60">Add stops from the list, from a place’s sheet, or by tapping anywhere on the map.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="border-b border-white/[0.06] px-5 py-3">
            <div className="flex items-baseline justify-between">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white/45">{stops.length} stop{stops.length > 1 ? 's' : ''}</p>
              {trip && <p className="text-[14px]"><span className="text-zest-300">{fmtKm(trip.km)}</span> · {fmtDur(trip.seconds)}</p>}
              {routing === 'loading' && <Loader2 className="h-4 w-4 animate-spin text-white/50" />}
            </div>
            <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-white/35">{routing === 'failed' ? 'No road route between these stops' : stops.length > 1 ? 'Driving · via OSRM' : 'Add one more stop to route'}</p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {stops.map((s, i) => (
              <div key={s.id + i}>
                <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-zest-400 text-[12px] font-bold text-pine-950">{LETTERS[i]}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[14px]">{s.name}</span><span className="block font-mono text-[10px] text-white/40">{coords(s.lat, s.lon)}</span></span>
                  <button onClick={() => onMove(i, -1)} disabled={!i} aria-label="Move up" className="text-white/50 hover:text-white disabled:opacity-25"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button onClick={() => onMove(i, 1)} disabled={i === stops.length - 1} aria-label="Move down" className="text-white/50 hover:text-white disabled:opacity-25"><ArrowDown className="h-3.5 w-3.5" /></button>
                  <button onClick={() => onRemove(i)} aria-label="Remove" className="text-white/50 hover:text-white"><X className="h-3.5 w-3.5" /></button>
                </div>
                {trip?.legs[i] && <p className="my-1 ml-7 border-l border-dashed border-white/15 py-1.5 pl-4 font-mono text-[10px] uppercase tracking-[0.14em] text-white/45">{fmtKm(trip.legs[i].km)} · {fmtDur(trip.legs[i].seconds)}</p>}
              </div>
            ))}
            {trip && (
              <>
                <button onClick={() => setShowSteps((v) => !v)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-zest-400 py-3 text-[13.5px] font-medium text-pine-950 hover:bg-zest-300">
                  <ListOrdered className="h-4 w-4" />{showSteps ? 'Hide directions' : 'Show directions'}
                </button>
                {showSteps && (
                  <ol className="mt-3 space-y-1">
                    {trip.steps.slice(0, 120).map((s, i) => (
                      <li key={i} className="flex gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.03]">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-white/15 text-[10px] text-white/60">{i + 1}</span>
                        <span><span className="block text-[13px]">{s.text}</span>{s.m > 0 && <span className="font-mono text-[10px] uppercase text-white/40">{fmtKm(s.m / 1000)}</span>}</span>
                      </li>
                    ))}
                  </ol>
                )}
                <a href={googleDirections(stops)} target="_blank" rel="noreferrer" className="mt-3 flex items-center justify-center gap-1.5 text-[12px] text-white/55 hover:text-white">Open in Google Maps <ExternalLink className="h-3 w-3" /></a>
              </>
            )}
          </div>
        </>
      )}
      <div className="border-t border-white/[0.06] p-3">
        {stops.length ? (
          <button onClick={onClear} className="flex w-full items-center justify-center gap-2 rounded-full border border-white/10 py-3 text-[13.5px] text-white/80 hover:bg-white/[0.05]"><Trash2 className="h-4 w-4" />Clear route</button>
        ) : (
          <button onClick={onStartHere} className="flex w-full items-center justify-center gap-2 rounded-full border border-white/10 py-3 text-[13.5px] text-white/80 hover:bg-white/[0.05]"><MapPin className="h-4 w-4" />Start from my location</button>
        )}
      </div>
    </div>
  );
}
