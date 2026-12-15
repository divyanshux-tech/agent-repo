import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Accessibility, ArrowLeft, ArrowRight, Baby, Building2, CalendarDays, Camera, Check, ChevronLeft, ChevronRight, ClipboardCheck, Compass, Gem,
  Heart, Info, Landmark, Leaf, Loader2, MapPin, Mic, Minus, Moon, Mountain, Music, Palette, PawPrint, Plus, Search, ShoppingBag, Sparkles,
  Sun, Tent, Trees, User, Users, UtensilsCrossed, Wallet, Waves, Zap,
} from 'lucide-react';
import { PageShell, Photo } from '../../components/explore/ui';
import { savePlan } from '../../components/results/ItineraryPlan';
import { API_URL } from '../../lib/api';
import { DESTINATIONS, STATES } from '../../data/india';

/* /plan-trip — a five-step trip planner. Every answer feeds the same plan_itinerary tool the chat and voice agents
   call, so the plan you get here is identical to asking Safar; it opens on /itinerary (Review + PDF). */

const STEPS = [
  ['Destination', MapPin], ['Dates & pace', CalendarDays], ['Interests', Heart], ['Budget & group', Wallet], ['Review', ClipboardCheck],
];
const POPULAR = [
  ['Jaipur', 'Rajasthan · forts & bazaars'], ['Goa', 'Konkan coast · beaches'], ['Varanasi', 'Uttar Pradesh · ghats'], ['Munnar', 'Kerala · tea hills'],
  ['Leh', 'Ladakh · high passes'], ['Agra', 'Uttar Pradesh · the Taj'], ['Hampi', 'Karnataka · ruined capital'], ['Udaipur', 'Rajasthan · lake palaces'],
];
const INTERESTS = [
  ['heritage', 'Heritage', Landmark], ['history', 'History', Building2], ['culture', 'Culture', Music], ['spiritual', 'Spiritual', Sparkles],
  ['trekking', 'Trekking', Mountain], ['adventure', 'Adventure', Compass], ['wildlife', 'Wildlife', PawPrint], ['nature', 'Nature', Trees],
  ['beaches', 'Beaches', Waves], ['food', 'Food', UtensilsCrossed], ['shopping', 'Shopping', ShoppingBag], ['photography', 'Photography', Camera],
  ['art', 'Art & crafts', Palette], ['nightlife', 'Nightlife', Moon], ['relaxation', 'Relaxation', Sun], ['offbeat', 'Hidden gems', Gem],
];
const PACES = [
  ['relaxed', 'Relaxed', 'Two or three stops a day, long lunches', '2–3 stops / day', Leaf],
  ['moderate', 'Moderate', 'A full day out with time to breathe', '4–5 stops / day', Compass],
  ['packed', 'Intense', 'Early starts, everything squeezed in', '6+ stops / day', Zap],
];
const STYLES = [
  ['budget', 'Budget', 'Hostels, buses, street food', 2000, '₹1.5k–2.5k / person / day', Tent],
  ['mid', 'Mid range', 'Clean 3-star stays, cabs, sit-down meals', 4000, '₹3k–5k / person / day', Building2],
  ['luxury', 'Luxury', 'Heritage hotels, private drivers, fine dining', 9000, '₹8k+ / person / day', Gem],
];
const PRESETS = [15000, 40000, 75000, 150000];
const LOADING = ['Reading the season for your dates…', 'Picking stays that fit the budget…', 'Balancing each day against your pace…', 'Adding food, hidden gems and travel legs…', 'Pricing every day in ₹…'];
const KEY = 'safar:plan-trip';

const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const nice = (s) => (s ? new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const dayCount = (a, b) => (a && b ? Math.round((new Date(b) - new Date(a)) / 86400000) + 1 : 0);

const blank = {
  destination: '', state: '', origin: 'Delhi', start: '', end: '', dayStart: '09:00', dayEnd: '20:00', pace: 'moderate',
  interests: [], budget: null, style: 'mid', adults: 2, children: 0, seniors: 0, notes: '',
};

export default function PlanTripPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [f, setF] = useState(() => {
    let saved = {};
    try { saved = JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { /* */ }
    return { ...blank, ...saved, ...(params.get('to') ? { destination: params.get('to') } : {}) };
  });
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(f)); } catch { /* */ } }, [f]);
  useEffect(() => { if (!busy) return undefined; const t = setInterval(() => setTick((n) => n + 1), 2200); return () => clearInterval(t); }, [busy]);

  const days = dayCount(f.start, f.end);
  const people = f.adults + f.children + f.seniors;
  const perDay = STYLES.find((s) => s[0] === f.style)[3];
  const estimate = Math.round((perDay * people * Math.max(1, days || 3)) / 1000) * 1000;
  const budget = f.budget ?? estimate;
  const filled = [f.destination, f.start && f.end, f.interests.length, f.budget, true].filter(Boolean).length;
  const pct = Math.round((filled / 5) * 100);
  const canNext = [!!f.destination.trim(), days > 0 && days <= 15, true, people > 0, true][step];

  const plan = async () => {
    setBusy(true); setErr(''); setTick(0);
    const group = people === 1 ? 'solo' : f.children || f.seniors ? 'family' : people === 2 ? 'couple' : 'friends';
    const extras = [
      ...f.interests,
      `day runs ${f.dayStart} to ${f.dayEnd}`,
      `${STYLES.find((s) => s[0] === f.style)[1].toLowerCase()} travel style`,
      f.children ? `${f.children} child${f.children > 1 ? 'ren' : ''}: keep activities age-appropriate` : '',
      f.seniors ? `${f.seniors} senior${f.seniors > 1 ? 's' : ''}: prefer step-free, short walks` : '',
      f.notes.trim(),
    ].filter(Boolean);
    try {
      const r = await fetch(`${API_URL}/api/v2/guide/tools/plan_itinerary`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: f.state && !f.destination.includes(f.state) ? `${f.destination}, ${f.state}` : f.destination,
          days, budget_inr: budget, origin: f.origin || 'Delhi', travellers: people, group_type: group, start_date: f.start,
          pace: f.pace, interests: extras.join(', '), language: 'en',
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.data?.days) throw new Error(j.detail || j.speak || 'The planner didn’t answer. Is the backend running?');
      savePlan(j.data);
      nav('/itinerary');
    } catch (e) { setErr(e.message); setBusy(false); }
  };

  return (
    <PageShell search={false}>
      {/* hero */}
      <section className="px-3 pt-4 sm:px-4">
        <div className="relative mx-auto max-w-[1400px] overflow-hidden rounded-[32px] bg-pine-950 text-white md:rounded-[40px]">
          <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/0/04/Ganga_Aarti_at_Dashashwamedh_Ghat%2C_Varanasi.jpg/1280px-Ganga_Aarti_at_Dashashwamedh_Ghat%2C_Varanasi.jpg"
            alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          <div className="absolute inset-0 bg-gradient-to-b from-pine-950/30 via-pine-950/60 to-pine-950" />
          <div className="relative px-6 pb-14 pt-20 text-center md:pb-16 md:pt-24">
            <div className="mb-5 inline-flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.22em] text-zest-300"><span className="h-1.5 w-1.5 rounded-full bg-zest-400" /> 20.59° N · 78.96° E · Trip planner</div>
            <h1 className="mx-auto max-w-[900px] font-heading text-[44px] font-light leading-[1] tracking-[-0.05em] md:text-[74px]">Plan a trip through <span className="text-zest-300">incredible India.</span></h1>
            <p className="mx-auto mt-6 max-w-[640px] text-[16.5px] font-light leading-[1.65] text-white/75">
              The Taj at sunrise, the ghats of Varanasi, Kerala’s backwaters, the passes of Ladakh. Tell Safar where, when and how, and it drafts the days, the travel legs and a ₹ budget you can book against.
            </p>
            <p className="mt-6 text-[13.5px] text-white/60">Would rather just describe it?{' '}
              <Link to="/voice" className="inline-flex items-center gap-1 text-white hover:underline"><Mic size={14} /> Talk to Safar</Link> or{' '}
              <Link to="/chat" className="text-white hover:underline">chat</Link>
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <div className="mt-10 grid gap-3 md:grid-cols-3">
          {[[CalendarDays, 'Hour by hour', 'Every day laid out with timings, travel legs and how long each stop takes.'],
            [Wallet, 'Priced in ₹', 'Stays, food, transport and tickets costed per day and per person.'],
            [Compass, 'Season aware', 'Safar checks the month against the region before it commits to a route.']].map(([I, t, b]) => (
            <div key={t} className="rounded-[24px] border border-pine-900/10 bg-white p-6">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-meadow-100 text-pine-800"><I size={18} /></span>
              <div className="mt-4 text-[11.5px] font-medium uppercase tracking-[0.18em] text-pine-900">{t}</div>
              <p className="mt-2 text-[14px] font-light leading-relaxed text-pine-600">{b}</p>
            </div>
          ))}
        </div>

        {busy ? <Drafting dest={f.destination} tick={tick} /> : (
          <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="rounded-[32px] border border-pine-900/10 bg-white p-6 md:p-10">
              {/* stepper */}
              <ol className="flex items-start justify-between gap-2">
                {STEPS.map(([label, I], i) => (
                  <li key={label} className="flex flex-1 flex-col items-center gap-2 text-center">
                    <button onClick={() => i <= step && setStep(i)} disabled={i > step} aria-label={label}
                      className={`grid h-11 w-11 place-items-center rounded-full border transition-colors ${i === step ? 'border-zest-500 bg-zest-400 text-pine-950' : i < step ? 'border-pine-900 bg-pine-900 text-white' : 'border-pine-900/15 text-pine-400'}`}>
                      {i < step ? <Check size={17} /> : <I size={17} />}
                    </button>
                    <span className={`hidden text-[10.5px] font-medium uppercase tracking-[0.16em] sm:block ${i === step ? 'text-pine-950' : 'text-pine-400'}`}>{label}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-4 text-[11px] uppercase tracking-[0.18em] text-pine-500">Step {step + 1} / 5 · {Math.round((step / 4) * 100)}% charted</div>
              <hr className="my-7 border-pine-900/10" />

              {step === 0 && <StepDestination f={f} set={set} />}
              {step === 1 && <StepDates f={f} set={set} days={days} />}
              {step === 2 && <StepInterests f={f} set={set} />}
              {step === 3 && <StepBudget f={f} set={set} days={days} people={people} estimate={estimate} />}
              {step === 4 && <StepReview f={f} days={days} people={people} budget={budget} goTo={setStep} setNotes={(notes) => set({ notes })} />}

              {err && <p className="mt-6 rounded-2xl bg-clay-100 p-4 text-[13.5px] text-clay-600">{err}</p>}
              <hr className="my-7 border-pine-900/10" />
              <div className="flex items-center justify-between">
                <button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} className="inline-flex items-center gap-2 rounded-full border border-pine-900/15 px-5 py-3 text-[14px] font-medium text-pine-900 disabled:opacity-40"><ArrowLeft size={16} /> Back</button>
                {step < 4 ? (
                  <button onClick={() => canNext && setStep((s) => s + 1)} disabled={!canNext} className="btn-zest px-6 py-3 text-[14px] font-medium disabled:opacity-50">Continue <ArrowRight size={16} /></button>
                ) : (
                  <button onClick={plan} className="btn-zest px-6 py-3 text-[14px] font-medium"><Sparkles size={16} /> Generate itinerary</button>
                )}
              </div>
              {!canNext && step === 1 && f.start && f.end && days > 15 && <p className="mt-3 text-right text-[12.5px] text-clay-600">Plans go up to 15 days.</p>}
            </div>

            <Summary f={f} days={days} people={people} budget={budget} pct={pct} />
          </div>
        )}
      </div>
      <div className="h-24" />
    </PageShell>
  );
}

/* ── step 1 ── */
function StepDestination({ f, set }) {
  const [q, setQ] = useState(f.destination);
  const hits = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (n.length < 2) return [];
    const d = DESTINATIONS.filter((x) => x.name.toLowerCase().includes(n)).slice(0, 6).map((x) => ({ name: x.name, state: x.state, item: x }));
    const s = STATES.filter((x) => x.name.toLowerCase().includes(n)).slice(0, 3).map((x) => ({ name: x.name, state: '', item: x }));
    return [...d, ...s];
  }, [q]);
  const pick = (name, state = '') => { setQ(name); set({ destination: name, state }); };
  return (
    <div>
      <Leg n="01" icon={MapPin} />
      <h2 className="font-heading text-[32px] font-light tracking-[-0.045em] text-pine-950 md:text-[42px]">Where are you <em className="not-italic text-pine-600">headed</em>?</h2>
      <p className="mt-2 text-[15px] font-light text-pine-600">Search all 36 states and union territories, or start from a route travellers love.</p>
      <label className="mt-6 block text-[11px] font-medium uppercase tracking-[0.18em] text-pine-500" htmlFor="dest">Search Indian states, cities or regions</label>
      <div className="relative mt-2">
        <div className="flex items-center gap-3 rounded-[20px] border border-pine-900/15 bg-meadow-50 px-5 py-4 focus-within:border-pine-900/50">
          <Search size={18} className="text-pine-500" />
          <input id="dest" value={q} onChange={(e) => { setQ(e.target.value); set({ destination: e.target.value, state: '' }); }} placeholder="Try Jaisalmer, Meghalaya, Spiti Valley…"
            className="w-full bg-transparent text-[16px] placeholder:text-pine-400 focus:outline-none" autoComplete="off" />
        </div>
        {hits.length > 0 && q !== f.destination + (f.state ? '' : '') && (
          <ul className="absolute inset-x-0 top-full z-10 mt-2 overflow-hidden rounded-[18px] border border-pine-900/10 bg-white shadow-card">
            {hits.map((h) => (
              <li key={`${h.name}${h.state}`}><button onClick={() => pick(h.name, h.state)} className="flex w-full items-center justify-between px-5 py-3 text-left text-[14px] hover:bg-meadow-50">
                <span>{h.name}</span><span className="text-[12px] text-pine-500">{h.state || 'State / UT'}</span></button></li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-8 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.2em] text-pine-500"><span className="h-1.5 w-1.5 rounded-full bg-zest-500" /> Travellers usually start here</div>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {POPULAR.map(([name, sub]) => {
          const item = DESTINATIONS.find((d) => d.name === name) || { name, wiki: name };
          const on = f.destination === name;
          return (
            <button key={name} onClick={() => pick(name, item.state || '')} className={`group relative aspect-[4/3] overflow-hidden rounded-[20px] text-left ring-2 ${on ? 'ring-zest-500' : 'ring-transparent'}`}>
              <Photo item={item} width={500} className="absolute inset-0 h-full w-full" imgClassName="transition-transform duration-700 group-hover:scale-105" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
              <span className="absolute bottom-3 left-3 right-3 text-white">
                <b className="block font-heading text-[18px] font-normal">{name}</b>
                <span className="block truncate text-[10.5px] uppercase tracking-[0.12em] text-white/70">{sub}</span>
              </span>
              {on && <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-zest-400 text-pine-950"><Check size={13} /></span>}
            </button>
          );
        })}
      </div>
      <label className="mt-8 block text-[11px] font-medium uppercase tracking-[0.18em] text-pine-500" htmlFor="origin">Starting from</label>
      <input id="origin" value={f.origin} onChange={(e) => set({ origin: e.target.value.slice(0, 60) })} placeholder="Your city"
        className="mt-2 w-full rounded-[16px] border border-pine-900/15 bg-meadow-50 px-5 py-3 text-[15px] focus:outline-none md:w-1/2" />
    </div>
  );
}

/* ── step 2 ── */
function StepDates({ f, set, days }) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const [view, setView] = useState(() => { const d = f.start ? new Date(`${f.start}T00:00:00`) : today; return new Date(d.getFullYear(), d.getMonth(), 1); });
  const clickDay = (d) => {
    const s = iso(d);
    if (!f.start || f.end || s < f.start) set({ start: s, end: '' });
    else set({ end: s });
  };
  const month = (base) => {
    const first = new Date(base.getFullYear(), base.getMonth(), 1);
    const lead = (first.getDay() + 6) % 7;
    const n = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    return (
      <div>
        <div className="mb-3 text-center text-[11.5px] font-medium uppercase tracking-[0.2em] text-pine-700">{base.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-pine-400">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={`${d}${i}`}>{d}</span>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: lead }).map((_, i) => <span key={`b${i}`} />)}
          {Array.from({ length: n }).map((_, i) => {
            const d = new Date(base.getFullYear(), base.getMonth(), i + 1);
            const s = iso(d);
            const past = d < today;
            const edge = s === f.start || s === f.end;
            const inside = f.start && f.end && s > f.start && s < f.end;
            return (
              <button key={s} disabled={past} onClick={() => clickDay(d)}
                className={`h-9 rounded-xl text-[13px] ${past ? 'text-pine-400/40' : edge ? 'bg-pine-900 text-white' : inside ? 'bg-zest-300/60 text-pine-950' : 'text-pine-800 hover:bg-meadow-100'} ${iso(today) === s && !edge ? 'ring-1 ring-zest-500' : ''}`}>{i + 1}</button>
            );
          })}
        </div>
      </div>
    );
  };
  const next = new Date(view.getFullYear(), view.getMonth() + 1, 1);
  return (
    <div>
      <Leg n="02" icon={CalendarDays} />
      <h2 className="font-heading text-[32px] font-light tracking-[-0.045em] text-pine-950 md:text-[42px]">When, and at what pace?</h2>
      <p className="mt-2 text-[15px] font-light text-pine-600">Your travel window sets the number of days; the pace decides how much goes into each one.</p>
      <div className="mt-6 grid grid-cols-2 gap-3">
        {[['Start date', f.start], ['End date', f.end]].map(([l, v]) => (
          <div key={l} className="rounded-[18px] border border-pine-900/10 bg-meadow-50 px-5 py-3">
            <div className="text-[10.5px] font-medium uppercase tracking-[0.18em] text-pine-500">{l}</div>
            <div className={`mt-1 text-[16px] ${v ? 'text-pine-950' : 'text-pine-400'}`}>{v ? nice(v) : 'Not picked'}</div>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-[22px] border border-pine-900/10 p-5">
        <div className="mb-2 flex justify-between">
          <button onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))} disabled={view <= new Date(today.getFullYear(), today.getMonth(), 1)} aria-label="Previous month" className="grid h-9 w-9 place-items-center rounded-full border border-pine-900/15 disabled:opacity-30"><ChevronLeft size={16} /></button>
          <button onClick={() => setView(next)} aria-label="Next month" className="grid h-9 w-9 place-items-center rounded-full border border-pine-900/15"><ChevronRight size={16} /></button>
        </div>
        <div className="grid gap-6 md:grid-cols-2">{month(view)}<div className="hidden md:block">{month(next)}</div></div>
        <div className="mt-4 border-t border-pine-900/10 pt-3 text-[11px] uppercase tracking-[0.18em] text-pine-500">
          {!f.start ? 'Pick your first day' : !f.end ? 'Now pick the last day' : `${days} day${days > 1 ? 's' : ''} · ${days - 1} night${days - 1 === 1 ? '' : 's'}`}
        </div>
      </div>

      <div className="mt-8 text-[11px] font-medium uppercase tracking-[0.18em] text-pine-500">Hours you want to be out</div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {[['Day starts', 'dayStart'], ['Day ends', 'dayEnd']].map(([l, k]) => (
          <label key={k} className="rounded-[18px] border border-pine-900/10 bg-meadow-50 px-5 py-3">
            <span className="block text-[10.5px] font-medium uppercase tracking-[0.18em] text-pine-500">{l}</span>
            <input type="time" value={f[k]} onChange={(e) => set({ [k]: e.target.value })} className="mt-1 w-full bg-transparent text-[16px] focus:outline-none" />
          </label>
        ))}
      </div>

      <div className="mt-8 text-[11px] font-medium uppercase tracking-[0.18em] text-pine-500">Travel pace</div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {PACES.map(([k, name, blurb, stops, I]) => <Choice key={k} on={f.pace === k} onClick={() => set({ pace: k })} icon={I} title={name} body={blurb} foot={stops} />)}
      </div>
    </div>
  );
}

/* ── step 3 ── */
function StepInterests({ f, set }) {
  const toggle = (k) => set({ interests: f.interests.includes(k) ? f.interests.filter((x) => x !== k) : [...f.interests, k] });
  return (
    <div>
      <Leg n="03" icon={Heart} />
      <h2 className="font-heading text-[32px] font-light tracking-[-0.045em] text-pine-950 md:text-[42px]">What pulls you out the door?</h2>
      <p className="mt-2 text-[15px] font-light text-pine-600">Pick as many as you like; Safar weights the days towards them. Skip it and you’ll get a balanced route.</p>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {INTERESTS.map(([k, label, I]) => {
          const on = f.interests.includes(k);
          return (
            <button key={k} onClick={() => toggle(k)} aria-pressed={on}
              className={`flex flex-col items-center gap-2 rounded-[20px] border px-3 py-5 text-[14px] transition-colors ${on ? 'border-pine-900 bg-pine-900 text-white' : 'border-pine-900/10 bg-meadow-50 text-pine-800 hover:border-pine-900/30'}`}>
              <I size={20} strokeWidth={1.6} /> {label}
            </button>
          );
        })}
      </div>
      <div className="mt-4 text-[11px] uppercase tracking-[0.18em] text-pine-500">{f.interests.length ? `${f.interests.length} selected` : 'None selected'}</div>
    </div>
  );
}

/* ── step 4 ── */
function StepBudget({ f, set, days, people, estimate }) {
  const b = f.budget;
  const d = Math.max(1, days || 1);
  return (
    <div>
      <Leg n="04" icon={Wallet} />
      <h2 className="font-heading text-[32px] font-light tracking-[-0.045em] text-pine-950 md:text-[42px]">What’s the budget?</h2>
      <p className="mt-2 text-[15px] font-light text-pine-600">A rough ceiling for the whole trip: stays, food, transport and tickets. Every cost Safar quotes is in ₹.</p>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-pine-500">Total trip budget</div>
          <div className="font-heading text-[48px] font-light tracking-[-0.04em] text-pine-950">{b ? inr(b) : 'Flexible'}</div>
        </div>
        {b && <button onClick={() => set({ budget: null })} className="rounded-full border border-pine-900/15 px-4 py-2 text-[12px] uppercase tracking-[0.14em]">Make it flexible</button>}
      </div>
      <input type="range" min={5000} max={500000} step={1000} value={b || estimate} onChange={(e) => set({ budget: +e.target.value })} className="mt-4 w-full accent-pine-900" aria-label="Budget" />
      <div className="flex justify-between text-[11.5px] text-pine-500"><span>₹5,000</span><span>₹5,00,000+</span></div>
      <div className="mt-4 flex flex-wrap gap-2">
        {PRESETS.map((p) => <button key={p} onClick={() => set({ budget: p })} className={`rounded-full border px-4 py-2 text-[13px] ${b === p ? 'border-pine-900 bg-pine-900 text-white' : 'border-pine-900/15'}`}>{inr(p)}</button>)}
      </div>
      <div className="mt-5 rounded-[20px] bg-meadow-50 p-5">
        {b ? (
          <div className="grid grid-cols-2 gap-4">
            <div><div className="text-[10.5px] uppercase tracking-[0.18em] text-pine-500">Per day</div><div className="text-[22px] text-pine-950">{inr(b / d)}</div></div>
            <div><div className="text-[10.5px] uppercase tracking-[0.18em] text-pine-500">Per traveller / day</div><div className="text-[22px] text-pine-950">{inr(b / d / Math.max(1, people))}</div></div>
            <p className="col-span-2 text-[13px] font-light text-pine-600">Across {d} day{d > 1 ? 's' : ''} for {people} traveller{people > 1 ? 's' : ''}.</p>
          </div>
        ) : <p className="text-[13.5px] font-light text-pine-600">No ceiling set. Safar prices the trip against your travel style: about <b className="font-medium text-pine-900">{inr(estimate)}</b> for {people} over {d} day{d > 1 ? 's' : ''}.</p>}
      </div>

      <div className="mt-8 text-[11px] font-medium uppercase tracking-[0.18em] text-pine-500">Travel style</div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {STYLES.map(([k, name, blurb, , foot, I]) => <Choice key={k} on={f.style === k} onClick={() => set({ style: k })} icon={I} title={name} body={blurb} foot={foot} />)}
      </div>

      <div className="mt-8 text-[11px] font-medium uppercase tracking-[0.18em] text-pine-500">Who’s travelling</div>
      <div className="mt-3 space-y-2">
        {[['adults', 'Adults', '13 and over', User, 1], ['children', 'Children', '0 – 12 years', Baby, 0], ['seniors', 'Seniors', '65 and over', Accessibility, 0]].map(([k, l, s, I, min]) => (
          <div key={k} className="flex items-center justify-between rounded-[18px] border border-pine-900/10 bg-meadow-50 px-4 py-3">
            <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-white text-pine-800"><I size={17} /></span>
              <div><div className="text-[14.5px] text-pine-950">{l}</div><div className="text-[10.5px] uppercase tracking-[0.14em] text-pine-500">{s}</div></div></div>
            <div className="flex items-center gap-3">
              <button onClick={() => set({ [k]: Math.max(min, f[k] - 1) })} disabled={f[k] <= min} aria-label={`Fewer ${l}`} className="grid h-9 w-9 place-items-center rounded-full border border-pine-900/15 disabled:opacity-30"><Minus size={15} /></button>
              <span className="w-5 text-center text-[17px]">{f[k]}</span>
              <button onClick={() => set({ [k]: Math.min(12, f[k] + 1) })} aria-label={`More ${l}`} className="grid h-9 w-9 place-items-center rounded-full border border-pine-900/15"><Plus size={15} /></button>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 flex items-center gap-2 text-[12.5px] font-light text-pine-500"><Info size={14} /> Adding children or seniors tells Safar to keep activities age-appropriate and step-free where it can.</p>
    </div>
  );
}

/* ── step 5 ── */
function StepReview({ f, days, people, budget, goTo, setNotes }) {
  const rows = [
    [0, 'Destination', `${f.destination}${f.state ? `, ${f.state}` : ''} · from ${f.origin || 'Delhi'}`],
    [1, 'Dates', `${nice(f.start)} → ${nice(f.end)} · ${days} days`],
    [1, 'Pace & hours', `${PACES.find((p) => p[0] === f.pace)[1]} · ${f.dayStart}–${f.dayEnd}`],
    [2, 'Interests', f.interests.length ? f.interests.map((k) => INTERESTS.find((i) => i[0] === k)[1]).join(', ') : 'Balanced'],
    [3, 'Budget', `${f.budget ? inr(budget) : `Flexible (≈ ${inr(budget)})`} · ${STYLES.find((s) => s[0] === f.style)[1]}`],
    [3, 'Travellers', `${f.adults} adult${f.adults > 1 ? 's' : ''}${f.children ? `, ${f.children} child${f.children > 1 ? 'ren' : ''}` : ''}${f.seniors ? `, ${f.seniors} senior${f.seniors > 1 ? 's' : ''}` : ''} (${people})`],
  ];
  return (
    <div>
      <Leg n="05" icon={ClipboardCheck} />
      <h2 className="font-heading text-[32px] font-light tracking-[-0.045em] text-pine-950 md:text-[42px]">Ready to draft?</h2>
      <p className="mt-2 text-[15px] font-light text-pine-600">Safar’s itinerary planner (the same one in chat and voice) builds the day-by-day plan with stays, food, hidden gems and a budget split. It opens on its own page with a PDF button.</p>
      <dl className="mt-6 grid gap-3 sm:grid-cols-2">
        {rows.map(([s, k, v]) => (
          <button key={k} onClick={() => goTo(s)} className="group rounded-[20px] border border-pine-900/10 bg-meadow-50 px-5 py-4 text-left hover:border-pine-900/30">
            <dt className="flex justify-between text-[10.5px] uppercase tracking-[0.16em] text-pine-500">{k}<span className="opacity-0 group-hover:opacity-100">Edit</span></dt>
            <dd className="mt-1.5 text-[15px] text-pine-950">{v}</dd>
          </button>
        ))}
      </dl>
      <label className="mt-7 block text-[11px] font-medium uppercase tracking-[0.18em] text-pine-500" htmlFor="notes">Anything else Safar should know?</label>
      <textarea id="notes" rows={4} value={f.notes} onChange={(e) => setNotes(e.target.value.slice(0, 300))}
        placeholder="Jain or vegetarian meals, a wheelchair-friendly route, one must-see temple, no early mornings…"
        className="mt-2 w-full rounded-[20px] border border-pine-900/15 bg-meadow-50 px-5 py-4 text-[15px] focus:border-pine-900/50 focus:outline-none" />
    </div>
  );
}

/* ── pieces ── */
const Leg = ({ n, icon: I }) => (
  <div className="mb-4 flex items-center gap-3 text-[11.5px] font-medium uppercase tracking-[0.22em] text-pine-500">
    <span className="grid h-9 w-9 place-items-center rounded-full bg-meadow-100 text-pine-800"><I size={16} /></span> Leg {n}
    <span className="h-px flex-1 border-t border-dashed border-pine-900/15" />
  </div>
);

const Choice = ({ on, onClick, icon: I, title, body, foot }) => (
  <button onClick={onClick} aria-pressed={on} className={`relative rounded-[22px] border p-5 text-left transition-colors ${on ? 'border-pine-900 bg-pine-900 text-white' : 'border-pine-900/10 bg-meadow-50 hover:border-pine-900/30'}`}>
    {on && <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-zest-400 text-pine-950"><Check size={13} /></span>}
    <span className={`grid h-10 w-10 place-items-center rounded-full ${on ? 'bg-white/10' : 'bg-white'}`}><I size={18} /></span>
    <div className="mt-4 font-heading text-[19px] font-normal">{title}</div>
    <p className={`mt-1 text-[13px] font-light leading-snug ${on ? 'text-white/75' : 'text-pine-600'}`}>{body}</p>
    <div className={`mt-3 text-[10.5px] uppercase tracking-[0.14em] ${on ? 'text-zest-300' : 'text-pine-500'}`}>{foot}</div>
  </button>
);

function Summary({ f, days, people, budget, pct }) {
  const rows = [
    [MapPin, 'Destination', f.destination ? `${f.destination}${f.state ? `, ${f.state}` : ''}` : null, 'Not chosen yet'],
    [CalendarDays, 'Dates', f.start && f.end ? `${nice(f.start)} → ${nice(f.end)}` : null, 'Pick a travel window', days ? `${days} days · ${days - 1} nights` : ''],
    [Users, 'Travellers', `${people} traveller${people > 1 ? 's' : ''}`],
    [Wallet, 'Budget', f.budget ? inr(budget) : null, `Flexible (≈ ${inr(budget)})`],
    [Compass, 'Pace & style', `${PACES.find((p) => p[0] === f.pace)[1]} · ${STYLES.find((s) => s[0] === f.style)[1]}`],
  ];
  return (
    <aside className="h-fit rounded-[32px] bg-pine-950 p-6 text-white lg:sticky lg:top-[92px]">
      <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.22em] text-zest-300"><span className="h-1.5 w-1.5 rounded-full bg-zest-400" /> Your trip so far</div>
      <div className="mt-4 font-heading text-[32px] font-light italic tracking-[-0.03em]">{f.destination || 'Somewhere in India'}</div>
      <ul className="mt-5 divide-y divide-white/10">
        {rows.map(([I, k, v, empty, sub]) => (
          <li key={k} className="flex gap-3 py-3.5">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${v ? 'bg-zest-400/15 text-zest-300' : 'bg-white/5 text-white/40'}`}><I size={15} /></span>
            <div><div className="text-[10.5px] uppercase tracking-[0.16em] text-white/45">{k}</div>
              <div className={`text-[14.5px] ${v ? 'text-white' : 'italic text-white/45'}`}>{v || empty}</div>
              {sub && <div className="text-[12px] text-zest-300">{sub}</div>}</div>
          </li>
        ))}
        <li className="flex gap-3 py-3.5">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${f.interests.length ? 'bg-zest-400/15 text-zest-300' : 'bg-white/5 text-white/40'}`}><Heart size={15} /></span>
          <div><div className="text-[10.5px] uppercase tracking-[0.16em] text-white/45">Interests</div>
            {f.interests.length ? <div className="mt-1 flex flex-wrap gap-1.5">{f.interests.map((k) => <span key={k} className="rounded-full border border-zest-400/40 px-2 py-0.5 text-[10.5px] uppercase tracking-[0.1em] text-zest-300">{k}</span>)}</div>
              : <div className="text-[14px] italic text-white/45">Nothing picked; Safar will keep it balanced</div>}</div>
        </li>
      </ul>
      <div className="mt-4 flex justify-between text-[10.5px] uppercase tracking-[0.18em] text-white/50"><span>Plan detail</span><span className="text-zest-300">{pct}%</span></div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-zest-400 transition-all" style={{ width: `${pct}%` }} /></div>
      <p className="mt-3 text-[12.5px] font-light text-white/55">The more you tell Safar, the sharper the day plan.</p>
    </aside>
  );
}

function Drafting({ dest, tick }) {
  return (
    <div className="mt-8 rounded-[32px] bg-pine-950 px-6 py-20 text-center text-white">
      <div className="text-[11px] font-medium uppercase tracking-[0.26em] text-zest-300">Drafting itinerary</div>
      <svg viewBox="0 0 520 120" className="mx-auto mt-8 w-full max-w-[520px]" aria-hidden="true">
        <path d="M10 90 C 80 40, 130 110, 200 80 S 300 10, 360 60 S 460 110, 510 50" fill="none" stroke="#D7EE4E" strokeWidth="2" strokeDasharray="700" strokeDashoffset="700">
          <animate attributeName="stroke-dashoffset" from="700" to="0" dur="3s" repeatCount="indefinite" />
        </path>
        {[[10, 90], [130, 95], [250, 45], [370, 70], [510, 50]].map(([x, y], i) => <circle key={x} cx={x} cy={y} r="5" fill="#D7EE4E" opacity={(tick + i) % 5 === 0 ? 1 : 0.5} />)}
      </svg>
      <div className="mt-8 font-heading text-[28px] font-light md:text-[38px]">{LOADING[tick % LOADING.length]}</div>
      <p className="mt-4 flex items-center justify-center gap-2 text-[14px] text-white/60"><Loader2 size={15} className="animate-spin" /> Matching seasons, timings and ₹ budgets across <b className="font-medium text-white">{dest}</b>. This usually takes under a minute.</p>
    </div>
  );
}
