import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, BadgeCheck, CalendarDays, Check, ClipboardCheck, Clock, Crosshair, ExternalLink, Footprints, Globe, HeartPulse,
  Hospital, Loader2, MapPin, MessageSquare, Mic, Phone, Pill, Search, ShieldAlert, ShieldCheck, Siren, Star, Users,
} from 'lucide-react';
import { PageShell } from '../../components/explore/ui';
import { Band, Eyebrow, H2, Lead, TryLines } from '../../components/site/blocks';
import SosModal from '../../components/safety/SosModal';
import { GemTile } from '../../components/gems/GemTile';
import { listGems } from '../../lib/gems';
import {
  EMBASSIES, NATIONAL, battery, crowdEstimate, hourLabel, locate, reverseGeocode, safetyBrief, safetyReviews, submitSafetyReview,
} from '../../lib/safety';
import { DESTINATIONS, STATES } from '../../data/india';

/* /safety — Safety & SOS. Everything shown is either a verified national number, live OpenStreetMap data near the
   place or the user, Wikivoyage "Stay safe" notes, or ratings real travellers left here. Crowd levels are a labelled
   estimate from season, weekday, fixed holidays and a typical hourly curve, never presented as live data. */

const CHIPS = ['Goa', 'Rishikesh', 'Varanasi', 'Jaipur', 'Manali', 'Delhi', 'Hampi', 'Shillong'];
const TABS = [['measures', '360° safety: before, during, after', ShieldCheck], ['crowd', 'Crowd estimate & quiet windows', Users], ['contacts', 'Emergency contacts & embassies', Phone]];
const CHECK_KEY = 'safar:safety-checklist';
const CHECKLIST = [
  'Share your itinerary and stay addresses with one person at home',
  'Save trusted contacts in the SOS panel (one-tap WhatsApp SOS)',
  'Keep ID copies offline (DigiLocker or photos) and a paper copy',
  'Note your stay’s landline and the nearest police station',
  'Carry a power bank; switch on location sharing for the trip',
  'Book stays and taxis through verified apps or state tourism',
  'Check the weather and road alerts the day before hill drives',
  'Keep ₹500–1,000 cash split across two places',
];
const DURING = [
  [Footprints, 'Moving around', 'Use prepaid or app taxis, share the ride, sit behind the driver. At night, ask the stay to call a known driver.'],
  [AlertTriangle, 'Touts and scams', 'Fixed “government” guides at gates, gem shops, fake ticket counters: decline politely and buy at the official window.'],
  [HeartPulse, 'Health', 'Sealed water, food cooked in front of you, ORS in the bag. Altitude: rest the first day above 3,000 m.'],
  [Users, 'Solo and women travellers', 'Choose stays with reviews from women, keep 1091 and 181 handy, and use the SOS panel’s live location if anything feels off.'],
];

const scoreTone = (v) => (v >= 4 ? 'bg-zest-300 text-pine-950' : v >= 3 ? 'bg-meadow-100 text-pine-900' : 'bg-clay-100 text-clay-600');

export default function SafetyPage() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('place') || '');
  const [place, setPlace] = useState(params.get('place') || '');
  const [coords, setCoords] = useState(null);
  const [brief, setBrief] = useState(null);
  const [state, setState] = useState({ loading: false, error: '' });
  const [tab, setTab] = useState('measures');
  const [sos, setSos] = useState(false);
  const [batt, setBatt] = useState(null);

  useEffect(() => { battery().then(setBatt); }, []);

  useEffect(() => {
    if (!place && !coords) return;
    let live = true;
    setState({ loading: true, error: '' });
    safetyBrief(coords ? { lat: coords.lat, lon: coords.lon } : { place })
      .then((b) => { if (live) { setBrief(b); setState({ loading: false, error: '' }); } })
      .catch((e) => { if (live) { setBrief(null); setState({ loading: false, error: e.message }); } });
    return () => { live = false; };
  }, [place, coords]);

  const go = (p) => {
    const v = p.trim();
    if (!v) return;
    setCoords(null); setPlace(v); setQuery(v); setParams({ place: v }, { replace: true });
  };
  const useMine = async () => {
    setState({ loading: true, error: '' });
    try {
      const p = await locate({ precise: true });
      const a = await reverseGeocode(p.lat, p.lon);
      setCoords({ ...p, label: a.town || a.label, state: a.state });
      setPlace(''); setQuery(a.town || 'My location');
    } catch (e) { setState({ loading: false, error: e.message }); }
  };

  const where = coords ? coords.label || 'your location' : place;
  const regionState = brief?.center?.state || coords?.state || STATES.find((s) => s.name.toLowerCase() === place.toLowerCase())?.name;

  return (
    <PageShell search={false}>
      {/* ── hero ── */}
      <section className="px-3 pt-4 sm:px-4">
        <div className="relative mx-auto max-w-[1400px] overflow-hidden rounded-[32px] bg-pine-950 px-6 pb-10 pt-14 text-white sm:px-10 md:rounded-[40px] md:px-14 md:pt-20">
          <div className="pointer-events-none absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full bg-rani-500/20 blur-[120px]" />
          <div className="pointer-events-none absolute -bottom-40 left-10 h-[380px] w-[380px] rounded-full bg-zest-400/10 blur-[120px]" />
          <div className="relative grid gap-10 lg:grid-cols-[1.25fr_1fr]">
            <div>
              <Eyebrow light>Safety &amp; SOS</Eyebrow>
              <h1 className="font-heading text-[42px] font-light leading-[1] tracking-[-0.05em] md:text-[66px]">
                Travel India boldly. <span className="text-zest-300">Help is one tap away.</span>
              </h1>
              <p className="mt-5 max-w-[560px] text-[16.5px] font-light leading-[1.65] text-white/70">
                Search any town to see the nearest police and hospitals, what travellers who went there say, and when it’s quietest.
                Or tap SOS: your live location, battery and a ready message go to your trusted contacts on WhatsApp.
              </p>
              <form onSubmit={(e) => { e.preventDefault(); go(query); }} className="mt-7 flex max-w-[560px] items-center gap-2 rounded-full bg-white p-1.5 pl-5 text-pine-950">
                <Search size={17} className="text-pine-500" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} list="safety-places" placeholder="Town, district or state, e.g. Kasol"
                  className="min-w-0 flex-1 bg-transparent py-2 text-[15px] placeholder:text-pine-400 focus:outline-none" aria-label="Search a place" />
                <datalist id="safety-places">{DESTINATIONS.slice(0, 300).map((d) => <option key={d.slug} value={d.name} />)}</datalist>
                <button className="rounded-full bg-pine-900 px-5 py-2.5 text-[13.5px] font-medium text-white">Check safety</button>
              </form>
              <div className="mt-4 flex flex-wrap gap-2">
                {CHIPS.map((c) => <button key={c} onClick={() => go(c)} className="rounded-full border border-white/15 px-3.5 py-1.5 text-[12.5px] text-white/80 hover:bg-white/10">{c}</button>)}
                <button onClick={useMine} className="inline-flex items-center gap-1.5 rounded-full bg-zest-300 px-3.5 py-1.5 text-[12.5px] font-medium text-pine-950"><Crosshair size={13} /> Update with my location</button>
              </div>
            </div>

            {/* live emergency core */}
            <div className="rounded-[28px] border border-white/10 bg-white/[0.05] p-5 backdrop-blur md:p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.2em] text-white/60"><span className="h-2 w-2 animate-pulse rounded-full bg-rani-500" /> Live emergency core</div>
                <span className="text-[12px] text-white/50">{batt ? `Battery ${batt.level}%` : ''}</span>
              </div>
              <button onClick={() => setSos(true)} className="mt-4 flex w-full items-center justify-between rounded-[22px] bg-rani-500 px-5 py-5 text-left hover:bg-rani-600">
                <span><span className="block text-[20px] font-medium">Open SOS</span><span className="text-[12.5px] text-white/80">WhatsApp live location · alarm · nearest help</span></span>
                <ShieldAlert size={30} />
              </button>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {NATIONAL.filter((x) => x.hot).map((x) => (
                  <a key={x.n} href={`tel:${x.n}`} className="rounded-[18px] bg-white/[0.07] px-4 py-3 hover:bg-white/[0.12]">
                    <div className="flex items-center justify-between"><span className="font-heading text-[26px] font-light text-zest-300">{x.n}</span><Phone size={15} className="text-white/50" /></div>
                    <div className="text-[12.5px] text-white/70">{x.name}</div>
                  </a>
                ))}
              </div>
              <p className="mt-3 text-[11.5px] font-light leading-relaxed text-white/45">112 works from any phone, on any network, even without balance. Press the power button 3 times on most Android phones to trigger 112’s panic call.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── result for the searched place / my location ── */}
      {(place || coords) && (
        <Band className="!mt-12">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <Eyebrow>Safety brief</Eyebrow>
              <H2>{where}</H2>
            </div>
            <div className="flex gap-2">
              <Link to={`/chat?q=${encodeURIComponent(`Is ${where} safe for travellers right now? Any tips?`)}`} className="inline-flex items-center gap-1.5 rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13px] font-medium"><MessageSquare size={14} /> Ask Safar</Link>
              <Link to={`/voice?q=${encodeURIComponent(`${where} kitna safe hai?`)}`} className="inline-flex items-center gap-1.5 rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13px] font-medium"><Mic size={14} /> Ask by voice</Link>
            </div>
          </div>
          {state.loading && <div className="mt-6 flex items-center gap-2 text-[14px] text-pine-500"><Loader2 size={16} className="animate-spin" /> Looking up police, hospitals and traveller reviews…</div>}
          {state.error && <p className="mt-6 rounded-2xl bg-clay-100 p-4 text-[14px] text-clay-600">{state.error} The numbers above still work everywhere.</p>}
          {brief && !state.loading && <Brief brief={brief} />}
        </Band>
      )}

      {/* ── tabs ── */}
      <Band className={place || coords ? '' : '!mt-16'}>
        <div className="flex gap-1 overflow-x-auto rounded-full bg-white p-1.5">
          {TABS.map(([k, l, I]) => (
            <button key={k} onClick={() => setTab(k)} className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-3 text-[13.5px] ${tab === k ? 'bg-pine-900 text-white' : 'text-pine-600 hover:text-pine-900'}`}>
              <I size={15} /> {l}
            </button>
          ))}
        </div>
        <div className="mt-8">
          {tab === 'measures' && <Measures onSos={() => setSos(true)} place={coords?.label || place} state={regionState} coords={coords} />}
          {tab === 'crowd' && <Crowd place={coords?.label || place} state={regionState} />}
          {tab === 'contacts' && <Contacts onSos={() => setSos(true)} />}
        </div>
      </Band>

      {/* ── agents ── */}
      <Band>
        <div className="grid gap-8 rounded-[32px] bg-white p-7 md:grid-cols-[1fr_1.2fr] md:p-10">
          <div>
            <Eyebrow>In the chat and voice guide</Eyebrow>
            <H2>Safar listens for trouble.</H2>
            <Lead className="mt-4">Say you’re lost, followed or hurt, in Hindi, Hinglish or English, and Safar opens this SOS panel before anything else. Ask whether a place is safe and it reads you the nearest help and what travellers rated it. Tell it how safe somewhere felt, and it saves your review here.</Lead>
          </div>
          <div className="space-y-5">
            <div><div className="mb-2 text-[12px] uppercase tracking-[0.16em] text-pine-500">Chat</div>
              <TryLines lines={['Is Kasol safe for a solo woman?', 'Nearest hospital to Hampi', 'Rate Pushkar 4/5 for safety: touts at the ghats but friendly people']} /></div>
            <div><div className="mb-2 text-[12px] uppercase tracking-[0.16em] text-pine-500">Voice</div>
              <TryLines mode="voice" lines={['Mujhe koi follow kar raha hai', 'Rishikesh raat mein safe hai?', 'Paas mein police station kahan hai?']} /></div>
          </div>
        </div>
      </Band>
      <div className="h-24" />
      <SosModal open={sos} onClose={() => setSos(false)} />
    </PageShell>
  );
}

/* ── the brief for one place ── */
function Brief({ brief }) {
  const n = brief.nearest || {};
  const c = brief.community || {};
  const groups = [['Police', Siren, n.police], ['Hospitals', Hospital, n.hospitals], ['Pharmacies', Pill, n.pharmacies]];
  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-5">
        <div className="grid gap-3 md:grid-cols-3">
          {groups.map(([label, I, list]) => (
            <div key={label} className="rounded-[24px] border border-pine-900/10 bg-white p-5">
              <div className="flex items-center gap-2 text-[13px] font-medium text-pine-900"><I size={16} /> {label}</div>
              {list?.length ? (
                <ul className="mt-3 space-y-3">
                  {list.slice(0, 3).map((p) => (
                    <li key={`${p.name}${p.lat}`} className="text-[13px]">
                      <div className="font-medium text-pine-900">{p.name}</div>
                      <div className="flex flex-wrap gap-x-3 text-pine-500">
                        {p.distance_km != null && <span>{p.distance_km} km</span>}
                        {p.phone && <a className="text-pine-800 underline" href={`tel:${p.phone}`}>Call</a>}
                        {p.lat && <a className="text-pine-800 underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`}>Route</a>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-3 text-[13px] font-light text-pine-500">None mapped within 5 km.</p>}
            </div>
          ))}
        </div>
        {brief.local_notes && (
          <div className="rounded-[24px] bg-white p-6">
            <div className="text-[12px] uppercase tracking-[0.16em] text-pine-500">Stay safe (Wikivoyage)</div>
            <p className="mt-2 whitespace-pre-line text-[14px] font-light leading-[1.7] text-pine-700">{brief.local_notes.slice(0, 900)}{brief.local_notes.length > 900 ? '…' : ''}</p>
          </div>
        )}
      </div>
      <div className="rounded-[24px] bg-pine-950 p-6 text-white">
        <div className="text-[12px] uppercase tracking-[0.16em] text-white/55">What travellers say</div>
        {c.enough ? (
          <>
            <div className="mt-3 flex items-end gap-3"><span className="font-heading text-[56px] font-light leading-none">{c.overall}</span><span className="pb-2 text-white/60">/ 5 safety</span></div>
            <div className="mt-3 flex flex-wrap gap-2 text-[12.5px]">
              {c.women && <span className="rounded-full bg-white/10 px-3 py-1">Women: {c.women}/5</span>}
              <span className="rounded-full bg-white/10 px-3 py-1">{c.count} review{c.count === 1 ? '' : 's'}</span>
              {c.scams_reported > 0 && <span className="rounded-full bg-rani-500/30 px-3 py-1">{c.scams_reported} mention touts/scams</span>}
              {c.after_dark_careful > 0 && <span className="rounded-full bg-white/10 px-3 py-1">{c.after_dark_careful} say careful after dark</span>}
            </div>
          </>
        ) : <p className="mt-3 text-[14px] font-light leading-relaxed text-white/70">Not enough reviews for a score yet. We only show scores real travellers gave. Been here? Add yours under “After” below.</p>}
        <ul className="mt-5 space-y-3">
          {(c.reviews || []).slice(0, 3).map((r) => (
            <li key={r.id || r.created_at} className="rounded-2xl bg-white/[0.06] p-3.5 text-[13px] font-light leading-relaxed text-white/80">“{r.tips}” <span className="text-white/45">— {r.author}, {r.rating}/5</span></li>
          ))}
          {(c.gems || []).filter((g) => g.notes).slice(0, 2).map((g) => (
            <li key={g.slug} className="rounded-2xl bg-white/[0.06] p-3.5 text-[13px] font-light text-white/80">
              <Link to={`/hidden-gems/${g.slug}`} className="text-zest-300">{g.name}</Link>: {g.notes}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ── before / during / after ── */
function Measures({ onSos, place, state, coords }) {
  const [done, setDone] = useState(() => { try { return JSON.parse(localStorage.getItem(CHECK_KEY)) || []; } catch { return []; } });
  const toggle = (i) => {
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i];
    setDone(next);
    try { localStorage.setItem(CHECK_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  };
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="rounded-[28px] border border-pine-900/10 bg-white p-6">
        <Phase n="01" title="Before you go" />
        <div className="mt-2 text-[12.5px] text-pine-500">{done.length}/{CHECKLIST.length} done · saved on this device</div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-meadow-100"><div className="h-full bg-zest-400 transition-all" style={{ width: `${(done.length / CHECKLIST.length) * 100}%` }} /></div>
        <ul className="mt-4 space-y-2">
          {CHECKLIST.map((c, i) => (
            <li key={c}>
              <button onClick={() => toggle(i)} className="flex w-full items-start gap-3 rounded-xl p-2 text-left text-[13.5px] font-light text-pine-700 hover:bg-meadow-50">
                <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border ${done.includes(i) ? 'border-pine-900 bg-pine-900 text-white' : 'border-pine-900/25'}`}>{done.includes(i) && <Check size={12} />}</span>
                <span className={done.includes(i) ? 'text-pine-400 line-through' : ''}>{c}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-[28px] bg-pine-900 p-6 text-white">
        <Phase n="02" title="While you travel" light />
        <button onClick={onSos} className="mt-4 flex w-full items-center gap-3 rounded-[20px] bg-rani-500 p-4 text-left hover:bg-rani-600">
          <ShieldAlert size={22} /><span><b className="block font-medium">SOS beacon</b><span className="text-[12.5px] text-white/80">Live location to your contacts on WhatsApp</span></span>
        </button>
        <ul className="mt-4 space-y-4">
          {DURING.map(([I, t, b]) => (
            <li key={t} className="flex gap-3">
              <I size={18} className="mt-0.5 shrink-0 text-zest-300" />
              <div><div className="text-[14px] font-medium">{t}</div><p className="mt-0.5 text-[13px] font-light leading-relaxed text-white/70">{b}</p></div>
            </li>
          ))}
        </ul>
      </div>
      <ReviewForm place={place} state={state} coords={coords} />
    </div>
  );
}

const Phase = ({ n, title, light }) => (
  <div className="flex items-center gap-3">
    <span className={`font-heading text-[13px] ${light ? 'text-zest-300' : 'text-pine-500'}`}>{n}</span>
    <h3 className={`font-heading text-[22px] font-light tracking-[-0.03em] ${light ? 'text-white' : 'text-pine-950'}`}>{title}</h3>
  </div>
);

function Stars({ value, onChange, label }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} onClick={() => onChange(n)} aria-label={`${n} of 5`}>
          <Star size={22} className={n <= value ? 'fill-zest-400 text-zest-500' : 'text-pine-400/40'} />
        </button>
      ))}
    </div>
  );
}

const Seg = ({ value, onChange, options }) => (
  <div className="flex gap-1 rounded-full bg-meadow-100 p-1">
    {options.map(([k, l]) => (
      <button key={k} type="button" onClick={() => onChange(k)} className={`flex-1 rounded-full px-2 py-1.5 text-[12px] ${value === k ? 'bg-white text-pine-950 shadow-sm' : 'text-pine-600'}`}>{l}</button>
    ))}
  </div>
);

function ReviewForm({ place, state, coords }) {
  const blank = { place: place || '', state: state || '', rating: 0, women_safety: 0, scams: 'none', after_dark: 'careful', tips: '', author: '' };
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState({ ok: false, text: '' });
  const [busy, setBusy] = useState(false);
  const [feed, setFeed] = useState([]);
  useEffect(() => { setF((x) => ({ ...x, place: place || x.place, state: state || x.state })); }, [place, state]);
  useEffect(() => { safetyReviews({}).then((s) => setFeed(s.reviews || [])).catch(() => {}); }, [msg.ok]);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const send = async (e) => {
    e.preventDefault();
    if (!f.place.trim() || !f.rating || f.tips.trim().length < 15) { setMsg({ ok: false, text: 'Add the place, an overall rating and a tip of at least 15 characters.' }); return; }
    setBusy(true);
    try {
      await submitSafetyReview({ ...f, women_safety: f.women_safety || null, lat: coords?.lat ?? null, lon: coords?.lon ?? null });
      setMsg({ ok: true, text: 'Thank you. Your review is live and Safar will share it with travellers who ask.' });
      setF({ ...blank, place: f.place, state: f.state });
    } catch (err) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  };
  return (
    <div className="rounded-[28px] border border-pine-900/10 bg-white p-6">
      <Phase n="03" title="After: rate how safe it felt" />
      <form onSubmit={send} className="mt-4 space-y-3 text-[13px]">
        <div className="grid grid-cols-2 gap-2">
          <input value={f.place} onChange={(e) => set('place')(e.target.value)} placeholder="Place you visited" className="rounded-xl border border-pine-900/15 px-3 py-2.5 focus:outline-none" aria-label="Place" />
          <select value={f.state} onChange={(e) => set('state')(e.target.value)} className="rounded-xl border border-pine-900/15 bg-white px-3 py-2.5" aria-label="State">
            <option value="">State</option>{STATES.map((s) => <option key={s.slug}>{s.name}</option>)}
          </select>
        </div>
        <div className="flex items-center justify-between"><span className="text-pine-600">Overall safety</span><Stars value={f.rating} onChange={set('rating')} label="Overall safety" /></div>
        <div className="flex items-center justify-between"><span className="text-pine-600">For women</span><Stars value={f.women_safety} onChange={set('women_safety')} label="Safety for women" /></div>
        <div><div className="mb-1 text-pine-600">Touts or scams</div><Seg value={f.scams} onChange={set('scams')} options={[['none', 'None'], ['minor', 'A few'], ['yes', 'Lots']]} /></div>
        <div><div className="mb-1 text-pine-600">After dark</div><Seg value={f.after_dark} onChange={set('after_dark')} options={[['fine', 'Fine'], ['careful', 'Be careful'], ['avoid', 'Avoid']]} /></div>
        <textarea value={f.tips} onChange={(e) => set('tips')(e.target.value.slice(0, 1000))} rows={3} placeholder="One tip for the next traveller: an area to avoid, a fair auto fare, a helpful stay…"
          className="w-full rounded-xl border border-pine-900/15 px-3 py-2.5 focus:outline-none" aria-label="Tip" />
        <input value={f.author} onChange={(e) => set('author')(e.target.value.slice(0, 40))} placeholder="Your first name (optional)" className="w-full rounded-xl border border-pine-900/15 px-3 py-2.5 focus:outline-none" aria-label="Name" />
        <button disabled={busy} className="btn-zest w-full justify-center py-2.5 text-[13.5px] font-medium">{busy ? 'Saving…' : 'Share my safety review'}</button>
        {msg.text && <p className={`text-[12.5px] ${msg.ok ? 'text-pine-700' : 'text-clay-600'}`}>{msg.ok && <BadgeCheck size={13} className="mr-1 inline" />}{msg.text}</p>}
      </form>
      {feed.length > 0 && (
        <div className="mt-5 border-t border-pine-900/10 pt-4">
          <div className="text-[11.5px] uppercase tracking-[0.16em] text-pine-500">Latest from travellers</div>
          <ul className="mt-2 space-y-2">
            {feed.slice(0, 4).map((r) => (
              <li key={r.id || r.created_at} className="text-[12.5px] font-light leading-relaxed text-pine-700">
                <b className="font-medium text-pine-900">{r.place}</b> <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[11px] ${scoreTone(r.rating)}`}>{r.rating}/5</span> “{r.tips.slice(0, 110)}{r.tips.length > 110 ? '…' : ''}”
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ── crowd estimate ── */
function Crowd({ place, state }) {
  const today = new Date().toISOString().slice(0, 10);
  const [day, setDay] = useState(today);
  const [gems, setGems] = useState([]);
  const dest = useMemo(() => DESTINATIONS.find((d) => place && d.name.toLowerCase() === place.toLowerCase()), [place]);
  const est = useMemo(() => crowdEstimate(new Date(`${day}T12:00:00`), {
    bestMonths: dest?.bestMonths || dest?.best_months || [], peakMonths: dest?.peakMonths || dest?.peak_months || [],
  }), [day, dest]);
  const st = state || dest?.state;
  useEffect(() => {
    if (!st) { setGems([]); return; }
    listGems({ state: st, limit: 4 }).then((r) => setGems(r?.gems || r || [])).catch(() => setGems([]));
  }, [st]);
  const max = Math.max(...est.hours, 1);
  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <div className="rounded-[28px] border border-pine-900/10 bg-white p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[12px] uppercase tracking-[0.16em] text-pine-500">Estimated crowd{place ? ` · ${place}` : ''}</div>
            <div className="mt-1 font-heading text-[34px] font-light tracking-[-0.04em] text-pine-950">{est.level}</div>
          </div>
          <label className="flex items-center gap-2 rounded-full border border-pine-900/15 px-4 py-2 text-[13px]"><CalendarDays size={14} />
            <input type="date" value={day} min={today} onChange={(e) => setDay(e.target.value || today)} className="bg-transparent focus:outline-none" aria-label="Visit date" />
          </label>
        </div>
        <div className="mt-6 flex h-40 items-end gap-[3px]" role="img" aria-label={`Hourly crowd estimate, quietest ${hourLabel(est.quiet[0])} to ${hourLabel(est.quiet[1])}`}>
          {est.hours.slice(5, 22).map((v, i) => {
            const h = i + 5;
            const quiet = h >= est.quiet[0] && h < est.quiet[1];
            return (
              <div key={h} className="group flex flex-1 flex-col items-center gap-1">
                <div className={`w-full rounded-t-md ${quiet ? 'bg-zest-400' : v / max > 0.75 ? 'bg-pine-900' : 'bg-pine-900/35'}`} style={{ height: `${Math.max(4, (v / max) * 100)}%` }} title={`${hourLabel(h)}: ${v}%`} />
                <span className="text-[9.5px] text-pine-500">{h % 3 === 0 ? hourLabel(h) : ''}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-zest-300/70 px-4 py-2 text-[13.5px] text-pine-950"><Clock size={14} /> Quiet window: {hourLabel(est.quiet[0])} – {hourLabel(est.quiet[1])}</span>
          {est.reasons.map((r) => <span key={r} className="rounded-full bg-meadow-100 px-3 py-1.5 text-[12.5px] text-pine-700">{r}</span>)}
        </div>
        <p className="mt-4 text-[12px] font-light leading-relaxed text-pine-500">
          An estimate, not live data: built from {dest ? `${dest.name}’s season, ` : 'the season, '}the weekday, fixed national holidays and the usual daily pattern at Indian sights (gates open early, tour buses late morning, an evening peak). Festivals like Diwali or local melas can make any day much busier.
        </p>
      </div>
      <div className="rounded-[28px] bg-pine-950 p-6 text-white">
        <div className="text-[12px] uppercase tracking-[0.16em] text-white/55">Quieter alternatives{st ? ` in ${st}` : ''}</div>
        {gems.length ? (
          <div className="mt-4 space-y-4 [&_a]:!bg-white [&_a]:!text-pine-900">{gems.slice(0, 2).map((g) => <GemTile key={g.slug} gem={g} />)}</div>
        ) : <p className="mt-3 text-[14px] font-light leading-relaxed text-white/70">Search a place above to see hidden gems nearby that travellers shared, usually far calmer than the headline sights.</p>}
        <Link to="/hidden-gems" className="mt-5 inline-flex items-center gap-1.5 text-[13px] text-zest-300">All hidden gems <ExternalLink size={13} /></Link>
      </div>
    </div>
  );
}

/* ── contacts ── */
function Contacts({ onSos }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <div className="rounded-[28px] border border-pine-900/10 bg-white p-6 md:p-8">
        <div className="text-[12px] uppercase tracking-[0.16em] text-pine-500">National helplines · free, 24x7</div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {NATIONAL.map((x) => (
            <a key={x.n} href={`tel:${x.n}`} className="flex items-start gap-4 rounded-[18px] border border-pine-900/10 p-4 hover:border-pine-900/30">
              <span className="font-heading text-[26px] font-light leading-none text-pine-950">{x.n}</span>
              <span><b className="block text-[13.5px] font-medium text-pine-900">{x.name}</b><span className="text-[12.5px] font-light text-pine-500">{x.detail}</span></span>
            </a>
          ))}
        </div>
      </div>
      <div className="space-y-5">
        <div className="rounded-[28px] bg-white p-6">
          <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.16em] text-pine-500"><Globe size={14} /> Embassies in New Delhi</div>
          <ul className="mt-3 divide-y divide-pine-900/10">
            {EMBASSIES.map((e) => (
              <li key={e.country} className="flex items-center justify-between py-2.5 text-[13.5px]">
                <a href={e.url} target="_blank" rel="noreferrer" className="text-pine-900 hover:underline">{e.country}</a>
                <a href={`tel:+91${e.phone.replace(/\D/g, '').replace(/^0/, '')}`} className="tabular-nums text-[12.5px] text-pine-600">{e.phone}</a>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11.5px] font-light text-pine-400">Switchboard numbers from each embassy’s site; check it for after-hours lines. Other countries: mea.gov.in lists every mission.</p>
        </div>
        <div className="rounded-[28px] bg-pine-900 p-6 text-white">
          <div className="flex items-center gap-2 text-[15px]"><ClipboardCheck size={16} /> Trusted contacts</div>
          <p className="mt-2 text-[13px] font-light text-white/70">Add up to five people. They get your live location on WhatsApp in one tap from the SOS panel. Saved on this device only.</p>
          <button onClick={onSos} className="mt-4 rounded-full bg-zest-300 px-4 py-2 text-[13px] font-medium text-pine-950">Manage in the SOS panel</button>
        </div>
        <div className="flex items-start gap-2 rounded-[20px] bg-meadow-100 p-4 text-[12.5px] font-light text-pine-700"><MapPin size={15} className="mt-0.5 shrink-0" /> Lost a passport? File a police report (FIR) first, then contact your embassy and the FRRO via indianfrro.gov.in.</div>
      </div>
    </div>
  );
}
