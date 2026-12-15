import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Compass, Expand, Globe2, Minus, Pause, Play, Plus, RotateCcw, Search, X,
  MapPin, Footprints, Rotate3d, Mic, Clock, Ticket, Plane, TrainFront, Sparkles, ExternalLink, Satellite, Glasses,
} from 'lucide-react';
import { PageShell } from '../../components/explore/ui';
import Immersive360 from '../../components/panorama/Immersive360';
import CompassLoader from '../../components/panorama/CompassLoader';
import { commandView } from '../../lib/viewControl';
import { API_URL } from '../../lib/api';
import {
  QUICK_PLACES, ORBIT_PLACES, streetViewUrl, satelliteUrl, earthUrl, fmtCoords, suggest, geocode, panoramaNear,
} from '../../lib/streetview';
import { cn } from '../../utils/cn';

/* /360 — VR tours of India (hand-verified Wikimedia 360s that keep turning and move from viewpoint to viewpoint
   by themselves), a free street view of any place (Google's keyless embed) with "Enter VR", and an orbital
   satellite view. Everything here is keyless and free. */

const MODES = [
  { id: 'tours', label: 'VR tours', icon: Glasses },
  { id: 'street', label: 'Street view', icon: Footprints },
  { id: 'orbit', label: 'Orbital view', icon: Satellite },
];
const STOP_S = 16; // seconds on each viewpoint before the tour moves on

const getJSON = async (path) => {
  const r = await fetch(`${API_URL}${path}`);
  if (!r.ok) throw new Error(`Request failed (${r.status})`);
  return r.json();
};
const loadTour = (id) => getJSON(`/api/v2/guide/tours/${encodeURIComponent(id)}`).then((j) => j.scene);

/* real download progress for the first panorama; the viewer then reads it from the browser cache */
function usePreload(url) {
  const [pct, setPct] = useState(null);
  useEffect(() => {
    if (!url) return undefined;
    const ctrl = new AbortController();
    setPct(0);
    (async () => {
      try {
        const res = await fetch(url, { signal: ctrl.signal, mode: 'cors' });
        const total = Number(res.headers.get('content-length')) || 0;
        if (!total || !res.body) { setPct(null); return; }
        const reader = res.body.getReader();
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          got += value.length;
          setPct(Math.min(99, (got / total) * 100));
        }
        setPct(100);
      } catch { if (!ctrl.signal.aborted) setPct(null); }
    })();
    return () => ctrl.abort();
  }, [url]);
  return pct;
}

/* ── the full-screen player: one place, its viewpoints, always moving ─────────────────────────── */
function Player({ scene, source, onClose, onStreet, onSearch }) {
  const shellRef = useRef(null);
  const stripRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const [spinning, setSpinning] = useState(true);
  const [touring, setTouring] = useState(true);
  const vantages = scene?.vantages || [];
  const current = vantages[index] || vantages[0];
  const pct = usePreload(vantages[0]?.panorama_url);
  const place = [scene?.name, scene?.state].filter(Boolean).join(' · ');

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape' && !document.fullscreenElement) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  /* the tour keeps going round: next viewpoint every STOP_S seconds, back to the first after the last */
  useEffect(() => {
    if (!ready || !touring || vantages.length < 2) return undefined;
    const t = setTimeout(() => setIndex((i) => (i + 1) % vantages.length), STOP_S * 1000);
    return () => clearTimeout(t);
  }, [ready, touring, index, vantages.length]);

  useEffect(() => {
    stripRef.current?.querySelector(`[data-i="${index}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [index]);

  const onReady = useCallback((ok, bad) => { if (ok) setReady(true); if (bad) setFailed(true); }, []);
  const onVantage = useCallback((_, i) => setIndex(i), []);
  const ctl = (action) => commandView('control_view', { action });
  const toggleSpin = () => { ctl(spinning ? 'pause' : 'resume'); setSpinning(!spinning); };
  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else shellRef.current?.requestFullscreen?.();
  };
  const story = scene?.story || {};
  const visit = story.visiting || {};

  return (
    <div className="fixed inset-0 z-[90] overflow-y-auto bg-pine-950 text-white" role="dialog" aria-modal="true" aria-label={`${scene?.name} in 360°`}>
      {/* top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-white/[0.06] bg-pine-950/85 px-4 backdrop-blur-xl sm:px-6">
        <button onClick={onClose} className="flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] text-white/80 hover:bg-white/[0.06] hover:text-white">
          <ArrowLeft className="h-4 w-4" /> {onStreet ? 'Back' : 'All tours'}
        </button>
        <p className="hidden min-w-0 truncate text-[11px] font-medium uppercase tracking-[0.22em] text-white/60 sm:block">
          <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-zest-400 align-middle" />360° · {place}
        </p>
        <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-white/70 hover:bg-white/[0.06] hover:text-white"><X className="h-4 w-4" /></button>
      </div>

      {/* viewer */}
      <div ref={shellRef} className="relative h-[calc(100svh-3.5rem)] w-full bg-pine-950">
        <Immersive360 scene={scene} controls={false} viewIndex={index} onVantage={onVantage} onReady={onReady} />

        {!ready && !failed && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-pine-950/80 backdrop-blur-sm">
            <CompassLoader label={pct == null || pct < 100 ? 'Unrolling the panorama' : 'Stitching the sphere'}
              detail={[place, fmtCoords(scene?.lat, scene?.lng)].filter(Boolean).join(' · ')}
              pct={pct ?? undefined} sub={source ? `Source · ${source}` : undefined} />
          </div>
        )}
        {failed && (
          <div className="absolute inset-0 z-20 grid place-items-center p-6 text-center">
            <div>
              <p className="font-display text-[22px] italic">This view wouldn’t open.</p>
              <p className="mt-2 text-[13px] text-white/60">Try another viewpoint{onStreet ? ', or go back to the street view' : ''}.</p>
            </div>
          </div>
        )}

        {ready && (
          <>
            {/* info card */}
            <div className="pointer-events-none absolute left-4 top-4 z-10 max-w-[300px] rounded-2xl border border-white/10 bg-pine-950/60 p-4 backdrop-blur-xl sm:left-6 sm:top-6">
              <div className="mb-2 flex items-center gap-2">
                <span className="rounded-full bg-zest-400 px-2 py-0.5 text-[10px] font-semibold text-pine-950">{(current?.kind || '360') === '360' ? 'VR 360°' : 'Photo'}</span>
                {touring && vantages.length > 1 && <span className="text-[10.5px] text-white/55">Tour · {index + 1}/{vantages.length}</span>}
              </div>
              <p className="text-[17px] font-medium leading-tight">{scene?.name}</p>
              <p className="mt-1 font-mono text-[10.5px] text-white/50">{fmtCoords(scene?.lat, scene?.lng)}</p>
              <p className="mt-2 line-clamp-2 text-[12px] font-light text-white/75">{current?.label}</p>
              <p className="mt-1 flex items-center gap-1 text-[10.5px] text-white/45"><Rotate3d className="h-3 w-3" /> drag to look around</p>
            </div>

            {(onStreet || onSearch) && (
              <div className="absolute right-4 top-4 z-10 flex gap-2 sm:right-6 sm:top-6">
                {onStreet && <button onClick={onStreet} className="flex items-center gap-1.5 rounded-full border border-white/15 bg-pine-950/60 px-3.5 py-2 text-[12px] backdrop-blur-xl hover:bg-pine-900"><Footprints className="h-3.5 w-3.5" /> Street view</button>}
                {onSearch && <button onClick={onSearch} className="flex items-center gap-1.5 rounded-full border border-white/15 bg-pine-950/60 px-3.5 py-2 text-[12px] backdrop-blur-xl hover:bg-pine-900"><Search className="h-3.5 w-3.5" /> Search</button>}
              </div>
            )}

            {/* viewpoint strip */}
            {vantages.length > 1 && (
              <div ref={stripRef} className="absolute inset-x-4 bottom-[4.5rem] z-10 mx-auto flex max-w-[860px] gap-1.5 overflow-x-auto rounded-full border border-white/10 bg-pine-950/55 p-1.5 backdrop-blur-xl [scrollbar-width:none]">
                {vantages.map((v, i) => (
                  <button key={v.panorama_url || i} data-i={i} onClick={() => { setIndex(i); setTouring(false); }}
                    className={cn('shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[11.5px] transition',
                      i === index ? 'bg-zest-400 font-medium text-pine-950' : 'text-white/70 hover:bg-white/[0.08] hover:text-white')}>
                    {v.label || `View ${i + 1}`}
                  </button>
                ))}
              </div>
            )}

            {/* credit */}
            <p className="absolute bottom-5 left-4 z-10 max-w-[45%] truncate rounded-full bg-pine-950/55 px-3 py-1.5 text-[10px] uppercase tracking-[0.12em] text-white/55 backdrop-blur-xl sm:left-6">
              {current?.attribution}
            </p>

            {/* controls */}
            <div className="absolute bottom-4 right-4 z-10 flex items-center gap-0.5 rounded-full border border-white/10 bg-pine-950/60 p-1 backdrop-blur-xl sm:right-6">
              <IconBtn label="Zoom out" onClick={() => ctl('zoom_out')}><Minus className="h-4 w-4" /></IconBtn>
              <IconBtn label="Zoom in" onClick={() => ctl('zoom_in')}><Plus className="h-4 w-4" /></IconBtn>
              <IconBtn label={spinning ? 'Stop turning' : 'Keep turning'} active={spinning} onClick={toggleSpin}><Compass className="h-4 w-4" /></IconBtn>
              {vantages.length > 1 && (
                <IconBtn label={touring ? 'Pause the tour' : 'Play the tour'} active={touring} onClick={() => setTouring((t) => !t)}>
                  {touring ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </IconBtn>
              )}
              <IconBtn label="Reset view" onClick={() => ctl('reset')}><RotateCcw className="h-4 w-4" /></IconBtn>
              <IconBtn label="Full screen" onClick={fullscreen}><Expand className="h-4 w-4" /></IconBtn>
            </div>
          </>
        )}
      </div>

      {/* the story under the view */}
      {(story.intro || scene?.description) && (
        <div className="mx-auto max-w-[1100px] px-5 py-14 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
            <div>
              {story.tagline && <p className="font-display text-[28px] italic leading-snug text-zest-300">{story.tagline}</p>}
              <p className="mt-5 text-[15px] font-light leading-relaxed text-white/80">{story.intro || scene?.description}</p>
              {story.history && <p className="mt-4 text-[15px] font-light leading-relaxed text-white/65">{story.history}</p>}
              {story.see_this?.length > 0 && (
                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                  {story.see_this.slice(0, 4).map((s) => (
                    <div key={s.title} className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                      <p className="flex items-center gap-1.5 text-[13.5px] font-medium"><Sparkles className="h-3.5 w-3.5 text-zest-400" />{s.title}</p>
                      <p className="mt-1.5 text-[12.5px] font-light leading-relaxed text-white/60">{s.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-3">
              {[[Clock, 'Best time', visit.best_time], [Clock, 'Hours', visit.hours], [Ticket, 'Entry', visit.entry],
                [Plane, 'Nearest airport', visit.nearest_airport], [TrainFront, 'Nearest station', visit.nearest_station]]
                .filter(([, , v]) => v).map(([Icon, k, v]) => (
                  <div key={k} className="flex gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-zest-400" />
                    <div><p className="text-[10.5px] uppercase tracking-[0.18em] text-white/45">{k}</p><p className="mt-1 text-[13px] font-light text-white/80">{v}</p></div>
                  </div>
                ))}
              <div className="flex flex-wrap gap-2 pt-2">
                <Link to={`/plan-trip?to=${encodeURIComponent(scene?.name || '')}`} className="rounded-full bg-zest-400 px-4 py-2.5 text-[13px] font-medium text-pine-950 hover:bg-zest-300">Plan this trip</Link>
                <Link to={`/voice?place=${encodeURIComponent(scene?.name || '')}`} className="flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2.5 text-[13px] text-white/85 hover:bg-white/[0.06]"><Mic className="h-3.5 w-3.5" /> Tour it with Safar</Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const IconBtn = ({ label, onClick, active, children }) => (
  <button onClick={onClick} aria-label={label} title={label}
    className={cn('grid h-9 w-9 place-items-center rounded-full transition', active ? 'bg-zest-400/90 text-pine-950' : 'text-white/75 hover:bg-white/10 hover:text-white')}>
    {children}
  </button>
);

/* ── search with suggestions (Photon), shared by street and orbital ───────────────────────────── */
function PlaceSearch({ placeholder, cta, onPick, busy }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (q.trim().length < 2) { setList([]); return undefined; }
    const ctrl = new AbortController();
    const t = setTimeout(() => suggest(q, ctrl.signal).then(setList).catch(() => {}), 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);
  const submit = async (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    setErr('');
    const p = await geocode(q).catch(() => null);
    if (p) { setOpen(false); onPick(p); } else setErr('Couldn’t find that place. Try a landmark and its city.');
  };
  return (
    <form onSubmit={submit} className="relative mx-auto w-full max-w-[640px]">
      <div className="flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] p-1.5 pl-5 backdrop-blur-xl focus-within:border-zest-400/60">
        <Search className="h-4 w-4 shrink-0 text-white/50" />
        <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)} placeholder={placeholder} aria-label="Search a place"
          className="min-w-0 flex-1 bg-transparent py-2 text-[14.5px] font-light text-white outline-none placeholder:text-white/40" />
        <button type="submit" disabled={busy} className="flex items-center gap-1.5 rounded-full bg-zest-400 px-5 py-2.5 text-[13.5px] font-medium text-pine-950 hover:bg-zest-300 disabled:opacity-60">
          {cta} <ArrowRight className="h-4 w-4" />
        </button>
      </div>
      {open && list.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-white/10 bg-pine-900/95 py-1.5 text-left shadow-lift backdrop-blur-xl">
          {list.map((p) => (
            <li key={`${p.name}${p.lat}${p.lng}`}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQ(p.name); setOpen(false); onPick(p); }}
                className="flex w-full items-center gap-3 px-4 py-2.5 hover:bg-white/[0.06]">
                <MapPin className="h-4 w-4 shrink-0 text-zest-400" />
                <span className="min-w-0"><span className="block truncate text-[13.5px] text-white">{p.name}</span>
                  <span className="block truncate text-[11.5px] text-white/50">{[p.region, p.country].filter(Boolean).join(' · ')}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {err && <p className="mt-3 text-center text-[12.5px] text-clay-400">{err}</p>}
    </form>
  );
}

/* ── VR tours ──────────────────────────────────────────────────────────────────────────────── */
function TourCard({ t, onOpen }) {
  return (
    <button onClick={() => onOpen(t)} className="group relative h-[300px] overflow-hidden rounded-[26px] bg-pine-900 text-left shadow-card">
      {t.cover && <img src={t.cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-110" />}
      <div className="absolute inset-0 bg-gradient-to-t from-pine-950/95 via-pine-950/30 to-transparent" />
      {t.views > 1 && <span className="absolute left-4 top-4 rounded-full bg-pine-950/60 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur">{t.views} views</span>}
      <span className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition group-hover:bg-zest-400 group-hover:text-pine-950"><Play className="h-4 w-4 translate-x-px" /></span>
      <div className="absolute inset-x-0 bottom-0 p-5">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-zest-300">{t.category}</p>
        <p className="mt-1 text-[21px] font-medium leading-tight text-white">{t.name}</p>
        <p className="mt-1 text-[12.5px] font-light text-white/65">{t.region}</p>
        <div className="mt-3 flex items-center justify-between">
          <span className="line-clamp-1 text-[11.5px] font-light text-white/50">{t.tagline || t.highlights?.join(' · ')}</span>
          <span className="ml-3 flex shrink-0 translate-y-1 items-center gap-1 text-[12px] font-medium text-zest-300 opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100">Enter VR <ArrowRight className="h-3.5 w-3.5" /></span>
        </div>
      </div>
    </button>
  );
}

function ToursMode({ tours, error, onOpen, setMode }) {
  const [cat, setCat] = useState('All');
  const cats = useMemo(() => ['All', ...new Set(tours.map((t) => t.category).filter(Boolean))], [tours]);
  const shown = cat === 'All' ? tours : tours.filter((t) => t.category === cat);
  return (
    <section className="bg-meadow-50 px-5 py-14 sm:px-8">
      <div className="mx-auto max-w-[1240px]">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-pine-500">Guided 360° tours</p>
            <h2 className="mt-2 text-[30px] font-medium tracking-tight text-pine-900">Stand inside the place.</h2>
            <p className="mt-2 max-w-[560px] text-[14px] font-light text-pine-600">Each tour turns slowly by itself and moves on to the next viewpoint. Drag to look around, or just watch.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {cats.map((c) => (
              <button key={c} onClick={() => setCat(c)}
                className={cn('rounded-full px-4 py-2 text-[13px] transition', c === cat ? 'bg-pine-900 text-white' : 'border border-pine-900/10 bg-white text-pine-700 hover:border-pine-900/30')}>{c}</button>
            ))}
          </div>
        </div>
        {error && <p className="rounded-2xl bg-white p-6 text-[14px] text-pine-600 shadow-card">The tours couldn’t load just now. Street and orbital views still work.</p>}
        {!error && !tours.length && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-[300px] animate-pulse rounded-[26px] bg-meadow-200" />)}</div>
        )}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((t) => <TourCard key={t.id} t={t} onOpen={onOpen} />)}
        </div>

        <div className="mt-16">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-pine-500">Free roam</p>
          <h2 className="mt-2 text-[26px] font-medium tracking-tight text-pine-900">Go anywhere else.</h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {[
              { icon: Footprints, title: 'Street view', body: 'Search any place in India and stand on the street there, then step into VR.', go: () => setMode('street') },
              { icon: Satellite, title: 'Orbital view', body: 'Fly over forts, ghats and valleys in live satellite imagery.', go: () => setMode('orbit') },
              { icon: Mic, title: 'Tour with Safar', body: 'Say “Mujhe Hampi dikhao” and Safar opens it, turns the view and tells the story.', to: '/voice' },
            ].map((c) => {
              const inner = (
                <>
                  <c.icon className="h-6 w-6 text-pine-700" />
                  <p className="mt-4 text-[17px] font-medium text-pine-900">{c.title}</p>
                  <p className="mt-1.5 text-[13.5px] font-light text-pine-600">{c.body}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-pine-800">Open <ArrowRight className="h-3.5 w-3.5" /></span>
                </>
              );
              const cls = 'block rounded-[24px] border border-pine-900/[0.06] bg-white p-6 text-left shadow-card transition hover:-translate-y-0.5';
              return c.to ? <Link key={c.title} to={c.to} className={cls}>{inner}</Link>
                : <button key={c.title} onClick={() => { c.go(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className={cls}>{inner}</button>;
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Street view ───────────────────────────────────────────────────────────────────────────── */
function StreetStage({ place, onBack, onVR, finding }) {
  const shellRef = useRef(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { setLoading(true); const t = setTimeout(() => setLoading(false), 8000); return () => clearTimeout(t); }, [place]);
  return (
    <div ref={shellRef} className="relative h-[78vh] min-h-[520px] overflow-hidden rounded-[28px] border border-white/10 bg-pine-950 shadow-lift">
      <iframe key={`${place.lat},${place.lng}`} title={`Street view of ${place.name}`} src={streetViewUrl(place.lat, place.lng)}
        className="absolute inset-0 h-full w-full" allowFullScreen referrerPolicy="no-referrer" allow="accelerometer; gyroscope; fullscreen"
        onLoad={() => setTimeout(() => setLoading(false), 600)} />
      {loading && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-pine-950">
          <CompassLoader label="Finding your footing on the street" detail={`${place.name}${place.region ? ` · ${place.region}` : ''}`} />
        </div>
      )}
      <button onClick={onBack} className="absolute left-4 top-4 z-20 flex items-center gap-1.5 rounded-full bg-pine-950/75 px-3.5 py-2 text-[12.5px] text-white backdrop-blur-xl hover:bg-pine-900">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to search
      </button>
      <div className="pointer-events-none absolute right-4 top-4 z-20 rounded-2xl bg-pine-950/75 px-4 py-3 text-right text-white backdrop-blur-xl">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zest-300"><span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-zest-400 align-middle" />Live · 360°</p>
        <p className="mt-1 text-[15px] font-medium">{place.name}</p>
        {place.region && <p className="text-[11.5px] font-light text-white/60">{place.region}</p>}
      </div>
      <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full bg-pine-950/80 p-1 text-[12.5px] text-white backdrop-blur-xl">
        <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2"><Footprints className="h-3.5 w-3.5" /> Street</span>
        <button onClick={onVR} disabled={finding} className="flex items-center gap-1.5 rounded-full bg-zest-400 px-4 py-2 font-medium text-pine-950 hover:bg-zest-300 disabled:opacity-70">
          <Glasses className="h-3.5 w-3.5" /> {finding ? 'Finding a 360°…' : 'Enter VR'}
        </button>
        <button onClick={() => (document.fullscreenElement ? document.exitFullscreen?.() : shellRef.current?.requestFullscreen?.())} aria-label="Full screen" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"><Expand className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

/* ── Orbital ───────────────────────────────────────────────────────────────────────────────── */
function OrbitStage({ q }) {
  return (
    <div className="relative h-[72vh] min-h-[480px] overflow-hidden rounded-[28px] border border-white/10 bg-pine-950 shadow-lift">
      <iframe key={q} title={`Satellite view of ${q}`} src={satelliteUrl(q)} className="absolute inset-0 h-full w-full" referrerPolicy="no-referrer" allowFullScreen />
      <div className="pointer-events-none absolute left-4 top-4 rounded-2xl bg-pine-950/75 px-4 py-3 text-white backdrop-blur-xl">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zest-300"><Globe2 className="mr-1 inline h-3 w-3" /> Live satellite</p>
        <p className="mt-1 text-[15px] font-medium">{q}</p>
      </div>
      <a href={earthUrl(q)} target="_blank" rel="noreferrer" className="absolute bottom-4 right-4 flex items-center gap-1.5 rounded-full bg-zest-400 px-4 py-2 text-[12.5px] font-medium text-pine-950 hover:bg-zest-300">
        Open in Google Earth (3D) <ExternalLink className="h-3.5 w-3.5" />
      </a>
    </div>
  );
}

/* ── page ──────────────────────────────────────────────────────────────────────────────────── */
export default function Tours360Page() {
  const [params, setParams] = useSearchParams();
  const mode = MODES.some((m) => m.id === params.get('mode')) ? params.get('mode') : 'tours';
  const setMode = (m) => setParams((p) => { const n = new URLSearchParams(p); n.set('mode', m); n.delete('tour'); return n; }, { replace: true });

  const [tours, setTours] = useState([]);
  const [toursError, setToursError] = useState(false);
  const [player, setPlayer] = useState(null); // { scene, source, fromStreet }
  const [opening, setOpening] = useState(null); // tour being fetched: show the compass straight away
  const [place, setPlace] = useState(null);
  const [finding, setFinding] = useState(false);
  const [vrNote, setVrNote] = useState('');
  const [orbitQ, setOrbitQ] = useState(ORBIT_PLACES[0]);
  const stageRef = useRef(null);

  useEffect(() => {
    getJSON('/api/v2/guide/tours').then((j) => setTours(j.tours || [])).catch(() => setToursError(true));
  }, []);

  const openTour = useCallback(async (t) => {
    setOpening(t);
    try {
      const scene = await loadTour(t.id);
      setPlayer({ scene, source: 'Wikimedia Commons' });
      setParams((p) => { const n = new URLSearchParams(p); n.set('tour', t.id); return n; }, { replace: true });
    } catch { setToursError(true); }
    setOpening(null);
  }, [setParams]);

  // ?tour=<id> opens a tour directly (shareable link, or from the voice/chat cards)
  const deep = params.get('tour');
  useEffect(() => {
    if (!deep || player || opening || !tours.length) return;
    const t = tours.find((x) => x.id === deep);
    if (t) openTour(t);
  }, [deep, tours]); // eslint-disable-line react-hooks/exhaustive-deps

  // ?mode=street&q=Hampi stands you on that street straight away (from the map and the agents)
  const wantStreet = mode === 'street' ? params.get('q') : null;
  useEffect(() => {
    if (!wantStreet) return;
    geocode(wantStreet).then((p) => p && setPlace(p)).catch(() => {});
  }, [wantStreet]);

  const closePlayer = useCallback(() => {
    setPlayer(null);
    setParams((p) => { const n = new URLSearchParams(p); n.delete('tour'); return n; }, { replace: true });
  }, [setParams]);

  const standThere = (p) => {
    setPlace(p); setVrNote('');
    setTimeout(() => stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const enterVR = async () => {
    if (!place) return;
    setFinding(true); setVrNote('');
    const hit = await panoramaNear(place, tours, loadTour).catch(() => null);
    setFinding(false);
    if (hit) setPlayer({ scene: hit.scene, source: hit.source, fromStreet: true });
    else setVrNote('No 360° or photo was found near this spot. Try a landmark nearby.');
  };

  const stats = useMemo(() => ({
    tours: tours.length,
    views: tours.reduce((n, t) => n + (t.views || 0), 0),
    states: new Set(tours.map((t) => (t.region || '').split(',').pop().trim()).filter(Boolean)).size,
  }), [tours]);
  const heroImg = tours.find((t) => t.id === 'varanasi')?.cover || tours[0]?.cover;

  return (
    <PageShell search={false}>
      <section className="relative overflow-hidden bg-pine-950 px-5 pb-16 pt-10 text-white sm:px-8">
        {heroImg && mode === 'tours' && <div aria-hidden="true" className="absolute inset-0 animate-pano-pan opacity-40" style={{ backgroundImage: `url(${heroImg})`, backgroundSize: 'auto 135%' }} />}
        {mode !== 'tours' && <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_50%_0%,rgba(215,238,78,0.12),transparent)]" />}
        <div className="absolute inset-0 bg-gradient-to-b from-pine-950/40 via-pine-950/60 to-pine-950" />
        <div className="relative mx-auto max-w-[1240px]">
          <div className="mx-auto flex w-fit gap-1 rounded-full border border-white/10 bg-white/[0.06] p-1 backdrop-blur-xl">
            {MODES.map((m) => (
              <button key={m.id} onClick={() => setMode(m.id)}
                className={cn('flex items-center gap-1.5 rounded-full px-4 py-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] transition sm:px-5',
                  mode === m.id ? 'bg-zest-400 text-pine-950' : 'text-white/65 hover:text-white')}>
                <m.icon className="h-3.5 w-3.5" /> {m.label}
              </button>
            ))}
          </div>

          {mode === 'tours' && (
            <div className="py-16 text-center sm:py-20">
              <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-zest-300">360° · Virtual reality</p>
              <h1 className="mx-auto mt-4 max-w-[820px] text-[40px] font-medium leading-[1.05] tracking-tight sm:text-[60px]">
                VR tours of <span className="font-display font-normal italic text-zest-300">incredible India</span>
              </h1>
              <p className="mx-auto mt-5 max-w-[600px] text-[15.5px] font-light text-white/70">Real 360° captures from forts, ghats, caves and temples. The view keeps turning and walks you from one vantage point to the next.</p>
              <div className="mt-10 flex justify-center gap-10 sm:gap-16">
                {[[stats.tours, 'guided tours'], [stats.views, 'verified vantage points'], [stats.states, 'states']].map(([n, l]) => (
                  <div key={l}><p className="text-[34px] font-medium tracking-tight">{n || '—'}</p><p className="text-[11px] uppercase tracking-[0.18em] text-white/50">{l}</p></div>
                ))}
              </div>
            </div>
          )}

          {mode === 'street' && (
            <div className="pt-14 text-center">
              {!place && (
                <>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-zest-300">Street view · free roam</p>
                  <h1 className="mx-auto mt-4 max-w-[820px] text-[40px] font-medium leading-[1.05] tracking-tight sm:text-[56px]">
                    Walk the streets <span className="font-display font-normal italic text-zest-300">before you land</span>
                  </h1>
                  <p className="mx-auto mt-5 max-w-[560px] text-[15px] font-light text-white/65">Search any place in India and stand right there at street level. Then step into VR for a 360° that turns by itself.</p>
                  <div className="mt-10"><PlaceSearch placeholder="Try the Taj Mahal, Hampi, or Chandni Chowk" cta="Stand there" onPick={standThere} /></div>
                  <p className="mt-8 text-[10.5px] font-semibold uppercase tracking-[0.24em] text-white/40">Or start here</p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    {QUICK_PLACES.map((p) => (
                      <button key={p.name} onClick={() => standThere(p)} className="rounded-full border border-white/15 bg-white/[0.05] px-4 py-2 text-[13px] text-white/85 hover:border-zest-400/60 hover:text-white">{p.name}</button>
                    ))}
                  </div>
                </>
              )}
              {place && (
                <div ref={stageRef} className="scroll-mt-24 text-left">
                  <StreetStage place={place} onBack={() => setPlace(null)} onVR={enterVR} finding={finding} />
                  {vrNote && <p className="mt-3 text-center text-[13px] text-clay-400">{vrNote}</p>}
                  <p className="mt-3 text-center text-[11.5px] font-light text-white/40">Street imagery © Google, shown through its public embed. Where no street imagery exists, the map opens instead.</p>
                </div>
              )}
            </div>
          )}

          {mode === 'orbit' && (
            <div className="pt-14 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-zest-300">Orbital view</p>
              <h1 className="mx-auto mt-4 max-w-[820px] text-[40px] font-medium leading-[1.05] tracking-tight sm:text-[56px]">
                See it <span className="font-display font-normal italic text-zest-300">from above</span>
              </h1>
              <div className="mt-9"><PlaceSearch placeholder="A fort, a ghat, a valley…" cta="Fly there" onPick={(p) => setOrbitQ([p.name, p.region].filter(Boolean).join(', '))} /></div>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {ORBIT_PLACES.map((p) => (
                  <button key={p} onClick={() => setOrbitQ(p)} className={cn('rounded-full border px-3.5 py-1.5 text-[12.5px] transition',
                    orbitQ === p ? 'border-zest-400 bg-zest-400 text-pine-950' : 'border-white/15 bg-white/[0.05] text-white/80 hover:text-white')}>{p.split(',')[0]}</button>
                ))}
              </div>
              <div className="mt-8 text-left"><OrbitStage q={orbitQ} /></div>
            </div>
          )}
        </div>
      </section>

      {mode === 'tours' && <ToursMode tours={tours} error={toursError} onOpen={openTour} setMode={setMode} />}

      {opening && !player && (
        <div className="fixed inset-0 z-[95] grid place-items-center bg-pine-950">
          <CompassLoader label="Finding the vantage points" detail={[opening.name, opening.region].filter(Boolean).join(' · ')} />
        </div>
      )}
      {finding && (
        <div className="fixed inset-0 z-[95] grid place-items-center bg-pine-950/95">
          <CompassLoader label="Finding a 360° capture" detail={[place?.name, place?.region].filter(Boolean).join(' · ')} sub="Wikimedia Commons · Wikipedia" />
        </div>
      )}
      {player && (
        <Player key={player.scene?.id} scene={player.scene} source={player.source} onClose={closePlayer}
          onStreet={player.fromStreet ? closePlayer : undefined}
          onSearch={player.fromStreet ? () => { closePlayer(); setPlace(null); } : undefined} />
      )}
    </PageShell>
  );
}
