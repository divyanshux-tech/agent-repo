import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Camera, Check, ImagePlus, Lightbulb, ListChecks, Loader2, LocateFixed, MapPin, Plus,
  Search, ShieldCheck, Star, Trash2, X,
} from 'lucide-react';
import { PageShell } from '../../components/explore/ui';
import { Eyebrow, H1, Lead } from '../../components/site/blocks';
import { loadLeaflet } from '../../components/results/MiniMap';
import { CATEGORIES, STANDARD_LABELS, compressImage, submitGem } from '../../lib/gems';
import { MONTHS, STATES } from '../../data/india';

/* /hidden-gems/share — five short steps. Everything a traveller needs to trust a place they've never heard of:
   where exactly it is, what it looks like, what to do there, how safe it is, and what locals know. */

const STATE_NAMES = STATES.map((s) => s.name).sort();
const STEPS = [
  { key: 'where', label: 'Location', icon: MapPin },
  { key: 'photos', label: 'Photos', icon: Camera },
  { key: 'about', label: 'About & things to do', icon: ListChecks },
  { key: 'safety', label: 'Review & safety', icon: ShieldCheck },
  { key: 'insights', label: 'Local insights', icon: Lightbulb },
];
const MIN_PHOTOS = 3;
const MAX_PHOTOS = 4;
const INDIA = { lat: 22.5, lon: 79 };

const blank = {
  name: '', state: '', district: '', nearest_town: '', lat: null, lon: null,
  category: 'valley', tagline: '', description: '', how_to_reach: '', best_months: [],
  things_to_do: [{ title: '', note: '' }, { title: '', note: '' }],
  review: { rating: 0, text: '', visited: '' },
  safety: {
    rating: 0, notes: '',
    standards: { solo_women: 'ok_with_care', after_dark: 'stay_in', network: 'patchy', medical_km: '', road: 'paved', family: true, permit: '' },
  },
  local_insights: ['', ''],
  submitted_by: '',
};

const inIndia = (lat, lon) => lat >= 6 && lat <= 37.5 && lon >= 68 && lon <= 97.5;
const matchState = (name) => {
  const n = (name || '').toLowerCase().replace(/&/g, 'and');
  return STATE_NAMES.find((s) => s.toLowerCase() === n) || STATE_NAMES.find((s) => n && (s.toLowerCase().includes(n) || n.includes(s.toLowerCase()))) || '';
};

/* ── inputs ───────────────────────────────────────────────────────────────── */
const Label = ({ children, hint, required }) => (
  <div className="mb-2 flex items-baseline justify-between gap-3">
    <span className="text-[13.5px] font-medium text-pine-900">{children}{required && <span className="text-clay-500"> *</span>}</span>
    {hint && <span className="text-[12px] font-light text-pine-500">{hint}</span>}
  </div>
);
const inputCls = 'w-full rounded-2xl border border-pine-900/15 bg-white px-4 py-3 text-[14.5px] font-light text-pine-900 outline-none transition-shadow placeholder:text-pine-400 focus:border-pine-700/50 focus:shadow-[0_0_0_4px_rgba(215,238,78,0.35)]';
const Field = ({ label, hint, required, children }) => <label className="block"><Label hint={hint} required={required}>{label}</Label>{children}</label>;

const Stars = ({ value, onChange, label }) => (
  <div role="radiogroup" aria-label={label} className="flex gap-1.5">
    {[1, 2, 3, 4, 5].map((n) => (
      <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} of 5`} onClick={() => onChange(n)}
        className="grid h-11 w-11 place-items-center rounded-2xl border border-pine-900/10 bg-white transition-transform hover:scale-105">
        <Star size={20} strokeWidth={1.5} className={n <= value ? 'fill-zest-400 text-zest-600' : 'text-pine-400/60'} />
      </button>
    ))}
  </div>
);

const Segmented = ({ options, value, onChange, label }) => (
  <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
    {options.map(([k, text]) => (
      <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)}
        className={`rounded-full px-3.5 py-2 text-[13px] transition-colors ${value === k ? 'bg-pine-900 text-white' : 'border border-pine-900/15 bg-white font-light text-pine-700 hover:border-pine-900/40'}`}>
        {text}
      </button>
    ))}
  </div>
);

/* ── the map pin picker ───────────────────────────────────────────────────── */
const PinMap = ({ lat, lon, onPick }) => {
  const host = useRef(null);
  const map = useRef(null);
  const marker = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let off = false;
    loadLeaflet().then((L) => {
      if (off || !host.current || map.current) return;
      const m = L.map(host.current, { zoomControl: true, scrollWheelZoom: false }).setView([INDIA.lat, INDIA.lon], 4);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(m);
      m.on('click', (e) => onPick(e.latlng.lat, e.latlng.lng));
      map.current = m;
    }).catch(() => setFailed(true));
    return () => { off = true; map.current?.remove(); map.current = null; marker.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const L = window.L;
    if (!L || !map.current || lat == null) return;
    if (!marker.current) {
      marker.current = L.marker([lat, lon], { draggable: true }).addTo(map.current);
      marker.current.on('dragend', () => { const p = marker.current.getLatLng(); onPick(p.lat, p.lng); });
    } else marker.current.setLatLng([lat, lon]);
    map.current.setView([lat, lon], Math.max(map.current.getZoom(), 13));
  }, [lat, lon]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) return <div className="grid h-[340px] place-items-center rounded-[22px] bg-meadow-100 text-[13.5px] font-light text-pine-600">The map couldn’t load. Use your live location or type the coordinates.</div>;
  return <div ref={host} className="h-[340px] overflow-hidden rounded-[22px] border border-pine-900/10 bg-meadow-100" />;
};

/* ── page ─────────────────────────────────────────────────────────────────── */
export default function ShareGemPage() {
  const [step, setStep] = useState(0);
  const [f, setF] = useState(blank);
  const [photos, setPhotos] = useState([]); // { file, url }
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [agree, setAgree] = useState(false);
  const [query, setQuery] = useState('');
  const top = useRef(null);

  const set = (patch) => setF((v) => ({ ...v, ...patch }));
  const setIn = (key, patch) => setF((v) => ({ ...v, [key]: { ...v[key], ...patch } }));
  const setStd = (patch) => setF((v) => ({ ...v, safety: { ...v.safety, standards: { ...v.safety.standards, ...patch } } }));

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) { firstStep.current = false; return; }
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [step]);

  /* location */
  const reverse = async (lat, lon) => {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&addressdetails=1&lat=${lat}&lon=${lon}`, { headers: { 'Accept-Language': 'en' } });
      const a = (await r.json())?.address || {};
      setF((v) => ({
        ...v,
        state: v.state || matchState(a.state),
        district: v.district || a.state_district || a.county || '',
        nearest_town: v.nearest_town || a.village || a.town || a.city || a.suburb || a.hamlet || '',
      }));
    } catch { /* fill by hand */ }
  };
  const pick = (lat, lon) => {
    const la = Number(lat.toFixed(6));
    const lo = Number(lon.toFixed(6));
    set({ lat: la, lon: lo });
    setError(inIndia(la, lo) ? '' : 'That pin is outside India. Hidden gems on Safar are places in India.');
    reverse(la, lo);
  };
  const useMyLocation = () => {
    if (!navigator.geolocation) { setError('Your browser can’t share its location. Drop a pin on the map instead.'); return; }
    setBusy('locating');
    navigator.geolocation.getCurrentPosition(
      (p) => { setBusy(''); pick(p.coords.latitude, p.coords.longitude); },
      (e) => { setBusy(''); setError(e.code === 1 ? 'Location permission was denied. Drop a pin on the map instead.' : 'Couldn’t get your location. Drop a pin on the map instead.'); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };
  const findPlace = async (e) => {
    e.preventDefault();
    if (query.trim().length < 3) return;
    setBusy('searching');
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&limit=1&q=${encodeURIComponent(query)}`, { headers: { 'Accept-Language': 'en' } });
      const hit = (await r.json())?.[0];
      if (hit) { pick(Number(hit.lat), Number(hit.lon)); if (!f.name) set({ name: query.split(',')[0].trim() }); } else setError('Couldn’t find that place. Try a nearby village or town, then move the pin.');
    } catch { setError('Search isn’t answering. Drop a pin on the map instead.'); }
    setBusy('');
  };

  /* photos */
  const addPhotos = async (files) => {
    setError('');
    const room = MAX_PHOTOS - photos.length;
    const list = [...files].slice(0, room);
    if (!list.length) { setError(`Up to ${MAX_PHOTOS} photos.`); return; }
    setBusy('photos');
    try {
      const out = [];
      for (const file of list) {
        const small = await compressImage(file);
        out.push({ file: small, url: URL.createObjectURL(small) });
      }
      setPhotos((p) => [...p, ...out]);
    } catch (err) { setError(err.message); }
    setBusy('');
  };
  const removePhoto = (i) => setPhotos((p) => { URL.revokeObjectURL(p[i].url); return p.filter((_, k) => k !== i); });
  const movePhoto = (i) => setPhotos((p) => (i === 0 ? p : [p[i], ...p.filter((_, k) => k !== i)]));

  /* checks for each step */
  const problems = useMemo(() => [
    [
      f.name.trim().length < 3 && 'Give the place a name.',
      !f.state && 'Choose the state.',
      (f.lat == null || !inIndia(f.lat, f.lon)) && 'Pin the exact location (live location or the map).',
    ],
    [photos.length < MIN_PHOTOS && `Add at least ${MIN_PHOTOS} photos (you have ${photos.length}).`],
    [
      f.description.trim().length < 60 && `Describe the place in a few sentences (${f.description.trim().length}/60 characters).`,
      !f.things_to_do.some((t) => t.title.trim().length >= 2) && 'Add at least one thing to do there.',
    ],
    [
      !f.review.rating && 'Rate the place.',
      f.review.text.trim().length < 20 && 'Write a short review (at least 20 characters).',
      !f.safety.rating && 'Give an overall safety rating.',
    ],
    [!agree && 'Confirm the photos are yours and the details are honest.'],
  ].map((list) => list.filter(Boolean)), [f, photos, agree]);

  const next = () => {
    if (problems[step].length) { setError(problems[step][0]); return; }
    setError('');
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const submit = async () => {
    const firstBad = problems.findIndex((p) => p.length);
    if (firstBad !== -1) { setStep(firstBad); setError(problems[firstBad][0]); return; }
    setBusy('sending');
    setError('');
    const st = f.safety.standards;
    const payload = {
      ...f,
      things_to_do: f.things_to_do.filter((t) => t.title.trim()).map((t) => ({ title: t.title.trim(), note: t.note.trim() })),
      local_insights: f.local_insights.map((s) => s.trim()).filter(Boolean),
      safety: { ...f.safety, standards: { ...st, medical_km: st.medical_km === '' ? null : Number(st.medical_km), permit: st.permit.trim() || null } },
    };
    try {
      setDone(await submitGem(payload, photos.map((p) => p.file)));
    } catch (err) { setError(err.message); }
    setBusy('');
  };

  if (done) {
    return (
      <PageShell search={false}>
        <div className="mx-auto max-w-[640px] px-5 py-24 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-zest-400 text-pine-950"><Check size={28} /></span>
          <h1 className="mt-6 font-heading text-[38px] font-light tracking-[-0.05em]">Thank you. {done.name} is live.</h1>
          <p className="mt-3 text-[16px] font-light leading-relaxed text-pine-600">
            Travellers can find it on the Hidden gems page and on nearby destination pages, and Safar will recommend it in chat and voice.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to={`/hidden-gems/${done.slug}`} className="btn-zest px-6 py-3 text-[14.5px] font-medium">See your gem</Link>
            <button onClick={() => { setDone(null); setF(blank); setPhotos([]); setStep(0); setAgree(false); }}
              className="rounded-full border border-pine-900/15 bg-white px-6 py-3 text-[14.5px] font-medium">Share another</button>
          </div>
        </div>
      </PageShell>
    );
  }

  const st = f.safety.standards;
  return (
    <PageShell search={false}>
      <div ref={top} className="mx-auto max-w-[1000px] scroll-mt-24 px-5 pt-10 sm:px-8 md:pt-14">
        <Link to="/hidden-gems" className="inline-flex items-center gap-1.5 text-[13px] font-light text-pine-500 hover:text-pine-900"><ArrowLeft size={14} /> Hidden gems</Link>
        <div className="mt-5">
          <Eyebrow>Share a hidden gem</Eyebrow>
          <H1 className="!text-[38px] md:!text-[54px]">Put a quiet place on the map.</H1>
          <Lead className="mt-4 max-w-[620px]">Five short steps. Be honest about safety and access: someone will plan a trip around what you write.</Lead>
        </div>

        {/* stepper */}
        <ol className="scrollbar-hide mt-10 flex gap-2 overflow-x-auto pb-1">
          {STEPS.map((s, i) => {
            const ok = i < step && !problems[i].length;
            return (
              <li key={s.key} className="shrink-0">
                <button onClick={() => (i <= step || !problems.slice(0, i).some((p) => p.length)) && setStep(i)}
                  className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] transition-colors ${i === step ? 'bg-pine-900 text-white' : ok ? 'bg-zest-300/60 text-pine-900' : 'border border-pine-900/10 bg-white font-light text-pine-600'}`}>
                  {ok ? <Check size={14} /> : <s.icon size={14} strokeWidth={1.6} />} <span>{i + 1}. {s.label}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="mt-6 rounded-[30px] border border-pine-900/10 bg-white p-5 sm:p-8">
          {step === 0 && (
            <div className="space-y-6">
              <div className="flex flex-col gap-3 sm:flex-row">
                <button type="button" onClick={useMyLocation} disabled={busy === 'locating'}
                  className="btn-zest justify-center px-5 py-3 text-[14px] font-medium">
                  {busy === 'locating' ? <Loader2 size={16} className="animate-spin" /> : <LocateFixed size={16} />} Use my live location
                </button>
                <form onSubmit={findPlace} className="flex flex-1 items-center gap-2 rounded-full border border-pine-900/15 px-4">
                  <Search size={15} className="text-pine-500" />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Or search a nearby village / town"
                    className="min-w-0 flex-1 bg-transparent py-3 text-[14px] font-light outline-none placeholder:text-pine-400" />
                  <button className="text-[13px] font-medium text-pine-800">{busy === 'searching' ? <Loader2 size={15} className="animate-spin" /> : 'Find'}</button>
                </form>
              </div>
              <PinMap lat={f.lat} lon={f.lon} onPick={pick} />
              <p className="-mt-3 text-[12.5px] font-light text-pine-500">
                {f.lat != null ? <>Pinned at {f.lat.toFixed(5)}, {f.lon.toFixed(5)}. Drag the pin to adjust.</> : 'Tap the map to drop a pin, or use your live location while you are there.'}
              </p>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Name of the place" required><input className={inputCls} value={f.name} maxLength={90} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Shnongpdeng" /></Field>
                <Field label="State" required>
                  <select className={inputCls} value={f.state} onChange={(e) => set({ state: e.target.value })}>
                    <option value="">Choose a state</option>
                    {STATE_NAMES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </Field>
                <Field label="District"><input className={inputCls} value={f.district} maxLength={60} onChange={(e) => set({ district: e.target.value })} /></Field>
                <Field label="Nearest town or village"><input className={inputCls} value={f.nearest_town} maxLength={60} onChange={(e) => set({ nearest_town: e.target.value })} /></Field>
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <Label hint={`${photos.length}/${MAX_PHOTOS}`} required>Add 3 to 4 photos you took there</Label>
              <p className="mb-5 text-[13.5px] font-light text-pine-600">The first photo is the cover. Wide shots of the place work best; add one of the way in if it’s tricky to find.</p>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {photos.map((p, i) => (
                  <div key={p.url} className="group relative aspect-square overflow-hidden rounded-[20px] bg-meadow-100">
                    <img src={p.url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                    {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-zest-400 px-2 py-0.5 text-[11px] font-medium text-pine-950">Cover</span>}
                    <div className="absolute inset-x-2 bottom-2 flex justify-between gap-1">
                      {i > 0 && <button type="button" onClick={() => movePhoto(i)} className="rounded-full bg-white/95 px-2.5 py-1 text-[11.5px]">Make cover</button>}
                      <button type="button" onClick={() => removePhoto(i)} aria-label="Remove photo" className="ml-auto grid h-7 w-7 place-items-center rounded-full bg-white/95"><Trash2 size={13} /></button>
                    </div>
                  </div>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <label className="grid aspect-square cursor-pointer place-items-center rounded-[20px] border-2 border-dashed border-pine-900/15 text-center text-pine-600 transition-colors hover:border-pine-700/40 hover:bg-meadow-50">
                    <span>
                      {busy === 'photos' ? <Loader2 className="mx-auto animate-spin" /> : <ImagePlus className="mx-auto" strokeWidth={1.5} />}
                      <span className="mt-2 block text-[13px] font-light">Add photo</span>
                    </span>
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple className="sr-only"
                      onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
                  </label>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <Label>What kind of place is it?</Label>
                <Segmented label="Category" value={f.category} onChange={(v) => set({ category: v })} options={CATEGORIES} />
              </div>
              <Field label="In one line" hint={`${f.tagline.length}/120`}><input className={inputCls} value={f.tagline} maxLength={120} onChange={(e) => set({ tagline: e.target.value })} placeholder="e.g. Boats that seem to float on a glass-clear river" /></Field>
              <Field label="Describe it" required hint={`${f.description.length}/2500`}>
                <textarea className={`${inputCls} min-h-[130px]`} value={f.description} maxLength={2500} onChange={(e) => set({ description: e.target.value })}
                  placeholder="What makes it special? What will someone see, hear, feel there?" />
              </Field>
              <div>
                <Label required hint="up to 8">Things to do there</Label>
                <div className="space-y-2.5">
                  {f.things_to_do.map((t, i) => (
                    <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
                      <input className={inputCls} value={t.title} maxLength={80} placeholder={i === 0 ? 'e.g. Sunrise at the viewpoint' : 'Another thing to do'}
                        onChange={(e) => set({ things_to_do: f.things_to_do.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)) })} />
                      <input className={inputCls} value={t.note} maxLength={240} placeholder="A short tip (optional)"
                        onChange={(e) => set({ things_to_do: f.things_to_do.map((x, k) => (k === i ? { ...x, note: e.target.value } : x)) })} />
                      <button type="button" aria-label="Remove" onClick={() => set({ things_to_do: f.things_to_do.filter((_, k) => k !== i) })}
                        className="grid h-12 w-12 place-items-center rounded-2xl border border-pine-900/10 text-pine-500 hover:text-pine-900" disabled={f.things_to_do.length === 1}><X size={16} /></button>
                    </div>
                  ))}
                </div>
                {f.things_to_do.length < 8 && (
                  <button type="button" onClick={() => set({ things_to_do: [...f.things_to_do, { title: '', note: '' }] })}
                    className="mt-3 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-pine-800"><Plus size={15} /> Add another</button>
                )}
              </div>
              <Field label="How to get there"><textarea className={`${inputCls} min-h-[90px]`} value={f.how_to_reach} maxLength={800} onChange={(e) => set({ how_to_reach: e.target.value })} placeholder="Nearest station or bus stand, road condition, last stretch on foot…" /></Field>
              <div>
                <Label hint="tap all that apply">Best months to go</Label>
                <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                  {MONTHS.map((m, i) => {
                    const on = f.best_months.includes(i + 1);
                    return (
                      <button key={m} type="button" aria-pressed={on}
                        onClick={() => set({ best_months: on ? f.best_months.filter((x) => x !== i + 1) : [...f.best_months, i + 1] })}
                        className={`rounded-xl py-2 text-[12.5px] ${on ? 'bg-pine-900 text-white' : 'border border-pine-900/10 font-light text-pine-600'}`}>{m}</button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-8">
              <div className="grid gap-6 md:grid-cols-2">
                <div><Label required>Your rating</Label><Stars label="Your rating" value={f.review.rating} onChange={(v) => setIn('review', { rating: v })} /></div>
                <Field label="When did you go?"><input className={inputCls} value={f.review.visited} maxLength={40} onChange={(e) => setIn('review', { visited: e.target.value })} placeholder="e.g. October 2026" /></Field>
              </div>
              <Field label="Your review" required hint={`${f.review.text.length}/1200`}>
                <textarea className={`${inputCls} min-h-[110px]`} value={f.review.text} maxLength={1200} onChange={(e) => setIn('review', { text: e.target.value })} placeholder="How was it really? Who would love it?" />
              </Field>

              <div className="rounded-[24px] bg-meadow-50 p-5 sm:p-6">
                <div className="flex items-center gap-2"><ShieldCheck size={18} className="text-pine-700" /><h3 className="font-heading text-[19px] font-medium tracking-[-0.03em]">Safety check</h3></div>
                <p className="mt-1 text-[13.5px] font-light text-pine-600">What you saw yourself. Travellers, especially women travelling alone, rely on this.</p>
                <div className="mt-6 space-y-6">
                  <div><Label required>Overall, how safe did it feel?</Label><Stars label="Safety rating" value={f.safety.rating} onChange={(v) => setIn('safety', { rating: v })} /></div>
                  {Object.entries(STANDARD_LABELS).map(([k, l]) => (
                    <div key={k}>
                      <Label>{l.label}</Label>
                      <Segmented label={l.label} value={st[k]} onChange={(v) => setStd({ [k]: v })}
                        options={Object.entries(l).filter(([key]) => key !== 'label')} />
                    </div>
                  ))}
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Nearest hospital or clinic" hint="km, roughly">
                      <input className={inputCls} type="number" min="0" max="500" value={st.medical_km} onChange={(e) => setStd({ medical_km: e.target.value })} placeholder="e.g. 12" />
                    </Field>
                    <div>
                      <Label>Good for families with kids?</Label>
                      <Segmented label="Family friendly" value={st.family ? 'yes' : 'no'} onChange={(v) => setStd({ family: v === 'yes' })} options={[['yes', 'Yes'], ['no', 'Not really']]} />
                    </div>
                  </div>
                  <Field label="Permits needed" hint="leave empty if none"><input className={inputCls} value={st.permit} maxLength={200} onChange={(e) => setStd({ permit: e.target.value })} placeholder="e.g. Inner Line Permit for Arunachal Pradesh" /></Field>
                  <Field label="Anything to watch out for?"><textarea className={`${inputCls} min-h-[90px]`} value={f.safety.notes} maxLength={800} onChange={(e) => setIn('safety', { notes: e.target.value })} placeholder="Strong currents, unfenced edges, landslides in monsoon, last bus at 4 pm…" /></Field>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <div>
                <Label hint="what only locals know">Local insights</Label>
                <div className="space-y-2.5">
                  {f.local_insights.map((s, i) => (
                    <div key={i} className="flex gap-2">
                      <input className={inputCls} value={s} maxLength={300} placeholder={['e.g. Ask for Mrs. Lyngdoh’s homestay; she cooks jadoh', 'e.g. Go before 9 am, day-trippers arrive by 11', 'Another tip'][Math.min(i, 2)]}
                        onChange={(e) => set({ local_insights: f.local_insights.map((x, k) => (k === i ? e.target.value : x)) })} />
                      <button type="button" aria-label="Remove" disabled={f.local_insights.length === 1}
                        onClick={() => set({ local_insights: f.local_insights.filter((_, k) => k !== i) })}
                        className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-pine-900/10 text-pine-500"><X size={16} /></button>
                    </div>
                  ))}
                </div>
                {f.local_insights.length < 8 && (
                  <button type="button" onClick={() => set({ local_insights: [...f.local_insights, ''] })} className="mt-3 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-pine-800"><Plus size={15} /> Add another</button>
                )}
              </div>
              <Field label="Your name, as shown on the gem" hint="optional"><input className={inputCls} value={f.submitted_by} maxLength={40} onChange={(e) => set({ submitted_by: e.target.value })} placeholder="e.g. Riya from Pune" /></Field>
              <label className="flex items-start gap-3 rounded-2xl bg-meadow-50 p-4 text-[13.5px] font-light leading-relaxed text-pine-700">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-4 w-4 accent-pine-800" />
                These are my own photos and an honest account of my visit. I haven’t included anyone’s phone number or private address.
              </label>
            </div>
          )}

          {error && <p role="alert" className="mt-6 rounded-2xl bg-clay-50 px-4 py-3 text-[13.5px] text-clay-600">{error}</p>}

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-pine-900/10 pt-6">
            <button type="button" onClick={() => { setError(''); setStep((s) => Math.max(0, s - 1)); }} disabled={step === 0}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[14px] font-medium text-pine-700 disabled:opacity-30"><ArrowLeft size={15} /> Back</button>
            {step < STEPS.length - 1 ? (
              <button type="button" onClick={next} className="btn-zest px-6 py-3 text-[14.5px] font-medium">Continue <ArrowRight size={15} /></button>
            ) : (
              <button type="button" onClick={submit} disabled={busy === 'sending'} className="btn-zest px-6 py-3 text-[14.5px] font-medium">
                {busy === 'sending' ? <><Loader2 size={16} className="animate-spin" /> Sharing…</> : <>Share this gem <Check size={16} /></>}
              </button>
            )}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
