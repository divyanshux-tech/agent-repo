import React, { useEffect, useRef, useState } from 'react';
import { LocateFixed, Maximize2, Minimize2 } from 'lucide-react';
import { cn } from '../../utils/cn';

/**
 * MiniMap — a live OpenStreetMap map for result cards (Leaflet, loaded from the CDN on first use,
 * like the street viewer). Pins are drawn as coloured dots (no marker images to host).
 *
 *   pins   [{ lat, lon, name, layer, info }]
 *   lines  [{ points: [[lat, lon], ...], color, label }]
 *   center { lat, lon }   used when there are no pins
 *
 * "My location" asks the browser for the user's position and keeps following it (watchPosition);
 * the position never leaves the device.
 */
const VERSION = '1.9.4';
let loader;
export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = `https://unpkg.com/leaflet@${VERSION}/dist/leaflet.css`;
      document.head.appendChild(css);
      const s = document.createElement('script');
      s.src = `https://unpkg.com/leaflet@${VERSION}/dist/leaflet.js`;
      s.onload = () => resolve(window.L);
      s.onerror = (e) => { loader = null; reject(e); };
      document.head.appendChild(s);
    });
  }
  return loader;
}

export const LAYER_COLORS = {
  sights: '#D7EE4E', food: '#E8845C', stays: '#5FB3B3', temples: '#E6F58A', atm: '#9DB4FF', hospital: '#FF6B8B',
  police: '#7FA7FF', bus: '#7ED38B', metro: '#C792EA', start: '#D7EE4E', end: '#5FB3B3', stop: '#7ED38B',
};
export const LINE_COLORS = ['#D7EE4E', '#5FB3B3', '#E8845C', '#C792EA'];

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default function MiniMap({ pins = [], lines = [], center, height = 220, className = '' }) {
  const hostRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const meRef = useRef(null);
  const watchRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const [big, setBig] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locErr, setLocErr] = useState('');

  // create once
  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then((L) => {
      if (cancelled || !hostRef.current || mapRef.current) return;
      const map = L.map(hostRef.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© OpenStreetMap contributors',
      }).addTo(map);
      L.control.zoom({ position: 'bottomright' }).addTo(map);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      draw();
    }).catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (watchRef.current != null) navigator.geolocation?.clearWatch(watchRef.current);
      try { mapRef.current?.remove(); } catch { /* gone */ }
      mapRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const draw = () => {
    const L = window.L;
    const map = mapRef.current;
    if (!L || !map) return;
    const group = layerRef.current;
    group.clearLayers();
    const bounds = [];
    lines.forEach((ln, i) => {
      if (!ln.points?.length) return;
      L.polyline(ln.points, { color: ln.color || LINE_COLORS[i % LINE_COLORS.length], weight: 4, opacity: 0.85 })
        .bindTooltip(esc(ln.label || ''), { sticky: true }).addTo(group);
      ln.points.forEach((p) => bounds.push(p));
    });
    pins.forEach((p) => {
      if (p.lat == null || p.lon == null) return;
      const color = LAYER_COLORS[p.layer] || '#D7EE4E';
      L.circleMarker([p.lat, p.lon], { radius: p.big ? 8 : 6, color: '#0B1A16', weight: 2, fillColor: color, fillOpacity: 0.95 })
        .bindPopup(`<strong>${esc(p.name)}</strong>${p.info ? `<br/><span style="opacity:.7">${esc(p.info)}</span>` : ''}`)
        .addTo(group);
      bounds.push([p.lat, p.lon]);
    });
    if (bounds.length > 1) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 });
    else if (bounds.length === 1) map.setView(bounds[0], 15);
    else if (center?.lat != null) map.setView([center.lat, center.lon], 13);
  };

  // redraw only when the content changes, not on every parent render (that would undo the user's panning)
  const sig = JSON.stringify([pins.map((p) => [p.lat, p.lon, p.name]), lines.map((l) => l.points?.length), center?.lat, center?.lon]);
  useEffect(draw, [sig]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => mapRef.current?.invalidateSize(), 220);
    return () => clearTimeout(t);
  }, [big]);

  const locate = () => {
    const L = window.L;
    if (!navigator.geolocation || !L || !mapRef.current) { setLocErr('Location is not available in this browser.'); return; }
    setLocErr('');
    setLocating(true);
    if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
    let first = true;
    watchRef.current = navigator.geolocation.watchPosition((pos) => {
      const ll = [pos.coords.latitude, pos.coords.longitude];
      setLocating(false);
      if (!meRef.current) {
        meRef.current = L.circleMarker(ll, { radius: 7, color: '#fff', weight: 3, fillColor: '#3B82F6', fillOpacity: 1 })
          .bindTooltip('You are here').addTo(mapRef.current);
      } else {
        meRef.current.setLatLng(ll);
      }
      if (first) { mapRef.current.setView(ll, 15); first = false; }
    }, (err) => {
      setLocating(false);
      setLocErr(err.code === 1 ? 'Location permission was denied.' : "Couldn't get your location.");
    }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 });
  };

  if (failed) return <p className="py-2 text-[12px] text-white/40">The map couldn't load.</p>;
  return (
    // "expand" grows the map in place: cards use backdrop-blur, which would trap a position:fixed overlay
    <div className={cn('relative', className)}>
      <div ref={hostRef} style={{ height: big ? '68vh' : height }} className="w-full overflow-hidden rounded-xl bg-forest-800" />
      <div className="absolute left-2 top-2 z-[500] flex gap-1.5">
        <button onClick={locate} className="flex items-center gap-1 rounded-full bg-forest-950/85 px-2.5 py-1 text-[11px] text-white/85 backdrop-blur hover:bg-forest-950">
          <LocateFixed className="h-3 w-3" /> {locating ? 'Locating…' : 'My location'}
        </button>
        <button onClick={() => setBig((b) => !b)} aria-label={big ? 'Shrink map' : 'Expand map'} className="grid h-6 w-6 place-items-center rounded-full bg-forest-950/85 text-white/85 backdrop-blur hover:bg-forest-950">
          {big ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
        </button>
      </div>
      {locErr && <p className="mt-1 text-[11px] text-rani-400">{locErr}</p>}
    </div>
  );
}
