import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus, Pause, Play, MapPin, ChevronDown, ArrowUp, ArrowDown, Footprints, Square } from 'lucide-react';
import { registerViewer, resolveView } from '../../lib/viewControl';
import { cn } from '../../utils/cn';
import StreetViewer, { MAPILLARY_TOKEN } from './StreetViewer';
import FlatPhoto, { commonsThumb } from './FlatPhoto';

/**
 * Immersive360 — full-bleed equirectangular viewer (Pannellum, MIT).
 *
 * A scene may carry several viewpoints (`scene.vantages`, each
 * { label, panorama_url, preview_url, attribution, kind, haov, vaov }).
 * The viewer owns which one is showing and answers the voice guide's
 * switch_view / control_view requests through lib/viewControl with what
 * really happened.
 *
 * Smoothness rules: blurred preview while the panorama decodes, cross-fade on
 * load, never a blank frame between scenes, no stock Pannellum chrome.
 */
const CSS = 'https://cdn.jsdelivr.net/npm/pannellum@2.5.6/build/pannellum.css';
const JS = 'https://cdn.jsdelivr.net/npm/pannellum@2.5.6/build/pannellum.js';
const SPIN = -1.6;
const HFOV = 100;

let loader;
function loadPannellum() {
  if (window.pannellum) return Promise.resolve();
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = CSS;
      document.head.appendChild(link);
      const s = document.createElement('script');
      s.src = JS;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  return loader;
}

const vantagesOf = (scene) => {
  if (!scene) return [];
  if (scene.vantages?.length) return scene.vantages;
  return scene.panorama_url ? [{ ...scene, label: scene.caption || scene.name }] : [];
};

const KIND_WORDS = { 360: 'a full 360° view', panorama: 'a wide panoramic photo', photo: 'a flat photo' };
const KIND_TAG = { 360: '360°', panorama: 'Wide', photo: 'Photo' };

/* what the guide needs to talk about the view on screen ("is building ke baare mein batao") */
const aboutView = (v) => (v ? {
  showing: v.subject || v.label,
  ...(v.about ? { about: String(v.about).slice(0, 500) } : {}),
} : {});

export default function Immersive360({ scene, onHotspot, onVantage, onLook, onReady, viewIndex, className = '', controls = true, autoTour = true }) {
  const hostRef = useRef(null);
  const viewerRef = useRef(null);
  const streetRef = useRef(null);
  const flatRef = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [rotating, setRotating] = useState(true);
  const [listOpen, setListOpen] = useState(false);
  // the chosen viewpoint belongs to one place; a new place starts at its first view
  const sceneKey = scene?.id || scene?.panorama_url || '';
  const [pick, setPick] = useState({ key: sceneKey, index: 0 });
  const index = pick.key === sceneKey ? pick.index : 0;
  const setIndex = useCallback((i) => setPick({ key: sceneKey, index: i }), [sceneKey]);

  const vantages = vantagesOf(scene);
  const current = vantages[Math.min(index, vantages.length - 1)] || null;

  /* Tours and walks play by themselves: the next stop every `scene.autoplay` seconds until the last.
     A walk always plays; a guided tour plays unless the voice guide is driving it (autoTour=false). */
  const [playing, setPlaying] = useState(true);
  const [walkInfo, setWalkInfo] = useState(null); // voice walk_to in progress: { target, i, n }
  const autoplay = scene?.autoplay && vantages.length > 1 && (scene.walk || autoTour) ? scene.autoplay : 0;
  useEffect(() => { setPlaying(true); setWalkInfo(null); }, [sceneKey]);
  useEffect(() => {
    if (!autoplay || !playing || index >= vantages.length - 1) return undefined;
    const t = setTimeout(() => setIndex(index + 1), autoplay * 1000);
    return () => clearTimeout(t);
  }, [autoplay, playing, index, vantages.length, setIndex]);
  // a page that draws its own viewpoint strip picks the view (viewIndex) and hears when it is on screen (onReady)
  useEffect(() => {
    if (viewIndex != null && viewIndex >= 0 && viewIndex < vantages.length && viewIndex !== index) setIndex(viewIndex);
  }, [viewIndex]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onReady?.(loaded, failed); }, [loaded, failed]); // eslint-disable-line react-hooks/exhaustive-deps
  // a Mapillary capture with a browser token becomes a walkable street, not a still sphere
  const street = Boolean(current?.mapillary_id && MAPILLARY_TOKEN);
  // only true equirectangular 360s go on a sphere; wide and flat photos are shown as photos
  const flat = Boolean(current && !street && (current.kind || '360') !== '360');

  useEffect(() => {
    if (!current) return;
    onVantage?.(current, index, vantages.length);
    if (!street) {
      onLook?.({
        image_url: current.vision_url || current.preview_url, label: `${scene?.name || ''} — ${current.subject || current.label || ''}`,
        lat: current.lat ?? scene?.lat, lon: current.lng ?? scene?.lng,
      });
    }
  }, [current?.panorama_url]); // eslint-disable-line react-hooks/exhaustive-deps

  const onStreetMove = useCallback((pos) => {
    onLook?.({ mapillary_id: pos.id, label: `${scene?.name || 'street'} — street level`, lat: pos.lat, lon: pos.lng, heading: pos.heading });
  }, [onLook, scene?.name]);

  useEffect(() => {
    if (flat) { setLoaded(false); setFailed(false); } // FlatPhoto reports its own load
    if (!current?.panorama_url || street || flat) return undefined;
    let cancelled = false;
    setLoaded(false);
    setFailed(false);

    const mountViewer = (panorama, retry) => {
      if (cancelled || !hostRef.current) return;
      const old = viewerRef.current;
      const mount = document.createElement('div');
      mount.style.cssText = 'position:absolute;inset:0;opacity:0;transition:opacity 900ms ease';
      hostRef.current.appendChild(mount);

      const viewer = window.pannellum.viewer(mount, {
        type: 'equirectangular',
        panorama,
        autoLoad: true,
        showControls: false,
        compass: false,
        autoRotate: SPIN,
        autoRotateInactivityDelay: 6000,
        hfov: HFOV,
        minHfov: 45,
        maxHfov: 115,
        friction: 0.12,
        hotSpots: (current.hotspots || []).map((h) => ({
          pitch: h.pitch ?? 0,
          yaw: h.yaw ?? 0,
          type: 'info',
          text: h.text || '',
          cssClass: 'safar-hotspot',
          clickHandlerFunc: () => onHotspot?.(h),
        })),
      });
      viewer.on('load', () => {
        if (cancelled) return;
        mount.style.opacity = '1';
        setLoaded(true);
        setRotating(true);
        // retire the previous view only after the new one is visible
        setTimeout(() => {
          try { old?.destroy(); } catch { /* gone */ }
          [...(hostRef.current?.children || [])].forEach((el) => el !== mount && el.remove());
        }, 950);
      });
      viewer.on('error', () => {
        if (cancelled) return;
        // very large originals exceed the GPU's texture size (black screen): try a 3840 px copy once
        try { viewer.destroy(); } catch { /* gone */ }
        mount.remove();
        if (retry) mountViewer(retry, null); else setFailed(true);
      });
      viewerRef.current = viewer;
    };

    loadPannellum()
      .then(() => mountViewer(current.panorama_url, commonsThumb(current.panorama_url)))
      .catch(() => setFailed(true));

    return () => { cancelled = true; };
  }, [current?.panorama_url, street, flat]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    try { viewerRef.current?.destroy(); } catch { /* gone */ }
  }, []);

  /* Turn the camera; for a flat photo, say honestly when it can't go further. */
  const turn = useCallback((action, degrees) => {
    const kind = current?.kind || '360';
    if (flat) {
      const r = flatRef.current?.turn(action, degrees);
      if (!r || r.unavailable) return r || { unavailable: 'The photo is still loading.' };
      return { done: !r.at_edge, action, view: current?.label, view_kind: KIND_WORDS[kind] || kind, ...aboutView(current), ...r };
    }
    const v = viewerRef.current;
    if (!v || !loaded) return { unavailable: 'The view is still loading.' };
    const deg = Math.max(10, Math.min(Number(degrees) || 45, 180));
    const ms = 1100;
    const stopSpin = () => { v.stopAutoRotate(); setRotating(false); };
    const done = (extra = {}) => ({ done: true, action, view: current?.label, view_kind: KIND_WORDS[kind] || kind, ...aboutView(current), ...extra });

    if (action === 'left' || action === 'right') {
      stopSpin();
      const target = v.getYaw() + (action === 'left' ? -deg : deg);
      v.setYaw(((target + 540) % 360) - 180, ms);
      return done({ turned_degrees: deg });
    }
    if (action === 'up' || action === 'down') {
      stopSpin();
      const p = v.getPitch() + (action === 'up' ? Math.min(deg, 40) : -Math.min(deg, 40));
      v.setPitch(Math.max(-60, Math.min(60, p)), ms);
      return done();
    }
    if (action === 'zoom_in') { v.setHfov(Math.max(v.getHfov() - 25, 45), ms); return done(); }
    if (action === 'zoom_out') { v.setHfov(Math.min(v.getHfov() + 25, 115), ms); return done(); }
    if (action === 'reset') { v.setYaw(0, ms); v.setPitch(0, ms); v.setHfov(HFOV, ms); return done(); }
    if (action === 'pause') { stopSpin(); return done(); }
    if (action === 'resume') { v.startAutoRotate(SPIN); setRotating(true); return done(); }
    return { unavailable: `I can't do "${action}" with the view.` };
  }, [loaded, current, flat]);

  /* Answer the guide: switch_view, control_view and look_around. */
  useEffect(() => registerViewer((tool, args = {}) => {
    const labels = vantages.map((v, i) => v.label || `View ${i + 1}`);
    const place = scene?.name || 'this place';
    const action = args.action;
    if (tool === 'walk_to') {
      if (!(street && streetRef.current)) return { place, unavailable: 'Street view is not open, so there is nowhere to walk.' };
      const steps = (args.steps || []).filter((s) => s && /^\d{1,20}$/.test(String(s.id)));
      if (steps.length < 2) return { place, unavailable: 'There is no path to walk.' };
      setPlaying(false);
      setWalkInfo({ target: args.target, i: 0, n: steps.length });
      const r = streetRef.current.walk(steps, 3500, (i, n) => {
        setWalkInfo((w) => (w ? { ...w, i: i + 1, n } : w));
        if (i + 1 >= n) setTimeout(() => setWalkInfo(null), 4000);
      });
      return { place, street_level: true, to: args.target, ...r };
    }
    if (tool === 'look_around') {
      if (street && streetRef.current) {
        return streetRef.current.where().then((at) => (at ? { place, street_level: true, ...at } : { unavailable: 'The street view is still loading.' }));
      }
      const lat = current?.lat ?? scene?.lat;
      const lng = current?.lng ?? scene?.lng;
      return { place, view: current?.label, view_kind: KIND_WORDS[current?.kind || '360'], ...aboutView(current), lat, lng, heading: null };
    }
    if (tool === 'control_view' && street && streetRef.current) {
      const s = streetRef.current;
      if (action === 'pause' && walkInfo) { s.stopWalk(); setWalkInfo(null); return { place, done: true, stopped_walking: true }; }
      const p = action === 'forward' || action === 'back' ? s.go(action) : s.turn(action, args.degrees);
      return p.then((r) => ({ place, street_level: true, ...r }));
    }
    if (tool === 'control_view' && (action === 'forward' || action === 'back')) {
      // no road to walk in a still view: the nearest thing is the next / previous viewpoint
      if (labels.length < 2) return { place, unavailable: 'This is a single still view; there is nowhere to walk to.' };
      const next = (index + (action === 'forward' ? 1 : -1) + labels.length) % labels.length;
      setIndex(next);
      return { place, switched: true, now: labels[next], position: `${next + 1} of ${labels.length}`,
        view_kind: KIND_WORDS[vantages[next].kind || '360'], ...aboutView(vantages[next]) };
    }
    if (tool === 'control_view') return { place, ...turn(action, args.degrees) };
    if (tool !== 'switch_view') return { unavailable: 'Unknown view command.' };
    if (!labels.length) return { place, unavailable: 'The view is still loading.' };
    if (labels.length === 1) return { place, only_view: labels[0], unavailable: 'This place has a single viewpoint.' };
    const { index: next } = resolveView(args.view, labels, index);
    if (next == null) return { place, not_found: String(args.view || ''), now: labels[index], available: labels };
    if (next === index) return { place, already_here: true, now: labels[index], available: labels, ...aboutView(current) };
    setIndex(next);
    return { place, switched: true, now: labels[next], position: `${next + 1} of ${labels.length}`, available: labels,
      view_kind: KIND_WORDS[vantages[next].kind || '360'], ...aboutView(vantages[next]) };
  }), [vantages, index, setIndex, scene?.name, scene?.lat, scene?.lng, turn, street, current, walkInfo]);

  const zoom = (d) => {
    if (flat) { flatRef.current?.zoom(d); return; }
    const v = viewerRef.current;
    if (v) v.setHfov(v.getHfov() + d, 400);
  };
  const toggleRotate = () => {
    if (flat) { flatRef.current?.toggleDrift(); return; }
    const v = viewerRef.current;
    if (!v) return;
    if (rotating) v.stopAutoRotate(); else v.startAutoRotate(SPIN);
    setRotating(!rotating);
  };

  return (
    <div className={`relative h-full w-full overflow-hidden bg-forest-950 ${className}`}>
      {current?.preview_url && !flat && (
        <img
          key={current.preview_url}
          src={current.preview_url}
          alt=""
          aria-hidden="true"
          className={`absolute inset-0 h-full w-full scale-110 object-cover blur-2xl transition-opacity duration-1000 ${loaded ? 'opacity-0' : 'opacity-60'}`}
        />
      )}
      <div ref={hostRef} className={cn('absolute inset-0', (street || flat) && 'invisible')} />
      {flat && (
        <FlatPhoto key={current.panorama_url} ref={flatRef} src={current.panorama_url} preview={current.preview_url}
          onLoad={() => { setLoaded(true); setFailed(false); }} onError={() => setFailed(true)} onDrift={setRotating} />
      )}
      {street && (
        <div className="absolute inset-0 z-[1]">
          <StreetViewer ref={streetRef} imageId={current.mapillary_id} onMove={onStreetMove} />
        </div>
      )}

      {!street && !loaded && !failed && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-white/5">
          <div className="h-full w-1/3 animate-[loadbar_1.4s_ease-in-out_infinite] bg-brass-400/70" />
        </div>
      )}
      {!street && failed && (
        <div className="absolute inset-0 grid place-items-center text-[13px] text-white/50">This view couldn't load.</div>
      )}

      {/* viewpoints: one small pill; the list opens only when asked for */}
      {controls && vantages.length > 1 && (
        <div className="absolute left-4 top-[104px] z-10 w-[230px] sm:left-6">
          <button onClick={() => setListOpen((o) => !o)}
            className="flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-forest-950/60 py-1.5 pl-2.5 pr-2 text-[11.5px] text-white/80 backdrop-blur-xl hover:text-white">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-brass-300" />
            <span className="truncate">{current?.label || `View ${index + 1}`}</span>
            <span className="shrink-0 text-[9.5px] font-medium text-brass-200/80">{KIND_TAG[current?.kind || '360'] || 'Photo'}</span>
            <span className="shrink-0 text-white/40">{index + 1}/{vantages.length}</span>
            <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 transition-transform', listOpen && 'rotate-180')} />
          </button>
          {listOpen && (
            <div className="mt-1.5 flex max-h-[40vh] flex-col gap-0.5 overflow-y-auto rounded-2xl border border-white/[0.08] bg-forest-950/80 p-1.5 backdrop-blur-xl">
              {vantages.map((v, i) => (
                <button key={v.panorama_url || i} onClick={() => { setIndex(i); setListOpen(false); }}
                  className={cn('flex items-start gap-2 rounded-xl px-2 py-1.5 text-left text-[11.5px] leading-snug',
                    i === index ? 'bg-brass-400/15 text-brass-200' : 'text-white/60 hover:bg-white/[0.05] hover:text-white')}>
                  <span className={cn('mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full', i === index ? 'bg-brass-400' : 'bg-white/25')} />
                  <span className="line-clamp-2 flex-1">{v.label || `View ${i + 1}`}</span>
                  <span className={cn('mt-px shrink-0 rounded-full px-1.5 py-px text-[9.5px] font-medium',
                    (v.kind || '360') === '360' ? 'bg-brass-400/20 text-brass-200' : 'bg-white/[0.07] text-white/45')}>
                    {KIND_TAG[v.kind || '360'] || 'Photo'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* a tour / walk playing by itself, or a voice walk in progress */}
      {controls && (autoplay > 0 || walkInfo) && (
        <div className="absolute bottom-[68px] left-5 z-10 flex items-center gap-2 rounded-full border border-brass-400/25 bg-forest-950/70 py-1 pl-3 pr-1 text-[11.5px] text-white/85 backdrop-blur-xl">
          <Footprints className="h-3.5 w-3.5 text-brass-300" />
          {walkInfo
            ? <span>Walking to {walkInfo.target} · {Math.min(walkInfo.i, walkInfo.n)}/{walkInfo.n}</span>
            : <span>{scene?.walk ? 'Walk' : 'Tour'} · stop {index + 1}/{vantages.length}{index >= vantages.length - 1 ? ' · arrived' : ''}</span>}
          <button onClick={() => {
            if (walkInfo) { streetRef.current?.stopWalk(); setWalkInfo(null); } else setPlaying((p) => !p);
          }} aria-label={walkInfo || playing ? 'Stop' : 'Play'} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white/10">
            {walkInfo ? <Square className="h-3 w-3" /> : playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
        </div>
      )}

      {/* walk buttons for street level (Mapillary also draws its own arrows on the road) */}
      {controls && street && (
        <div className="absolute bottom-5 left-5 z-10 flex items-center gap-1 rounded-full border border-white/10 bg-forest-950/60 p-1 backdrop-blur-xl">
          <button onClick={() => { streetRef.current?.stopWalk(); setWalkInfo(null); setPlaying(false); streetRef.current?.go('forward'); }} className="grid h-8 w-8 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white" aria-label="Walk forward"><ArrowUp className="h-3.5 w-3.5" /></button>
          <button onClick={() => { streetRef.current?.stopWalk(); setWalkInfo(null); setPlaying(false); streetRef.current?.go('back'); }} className="grid h-8 w-8 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white" aria-label="Walk back"><ArrowDown className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {controls && loaded && !street && (
        <div className="absolute bottom-5 left-5 z-10 hidden items-center sm:flex gap-1 rounded-full border border-white/10 bg-forest-950/60 p-1 backdrop-blur-xl">
          <button onClick={() => zoom(15)} className="grid h-8 w-8 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white" aria-label="Zoom out"><Minus className="h-3.5 w-3.5" /></button>
          <button onClick={toggleRotate} className="grid h-8 w-8 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white" aria-label={rotating ? 'Pause rotation' : 'Resume rotation'}>
            {rotating ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button onClick={() => zoom(-15)} className="grid h-8 w-8 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white" aria-label="Zoom in"><Plus className="h-3.5 w-3.5" /></button>
        </div>
      )}
    </div>
  );
}
