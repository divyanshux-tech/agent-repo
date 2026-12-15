import React, { useState } from 'react';
import {
  Plane, BedDouble, TrainFront, Route, CloudSun, ShieldCheck, Wallet, Orbit, X, ArrowLeftRight,
  Minus, Plus, Search, MapPin, Phone, Mic, Car, ListChecks,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { ALL_PLACES, PLACE_GROUPS, searchPlaces } from '../../lib/places';

/* Every panel turns a form into a plain-language request for the agent,
   so answers stay conversational and the same tools run as in chat/voice. */

const inDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
const nice = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

const Label = ({ children }) => <div className="mb-2 mt-5 text-[10.5px] font-medium uppercase tracking-[0.2em] text-white/35 first:mt-0">{children}</div>;

const Field = ({ icon: Icon = MapPin, ...props }) => (
  <label className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 transition-colors focus-within:border-brass-400/40">
    {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-brass-400/80" />}
    <input {...props} className="min-w-0 flex-1 bg-transparent text-[13px] text-white placeholder:text-white/30 focus:outline-none [color-scheme:dark]" />
  </label>
);

const Stepper = ({ value, onChange, min = 1, max = 12 }) => (
  <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-2 py-1.5">
    <button type="button" onClick={() => onChange(Math.max(min, value - 1))} className="grid h-7 w-7 place-items-center rounded-full text-white/60 hover:bg-white/10" aria-label="Fewer"><Minus className="h-3.5 w-3.5" /></button>
    <span className="text-[13.5px] text-white">{value}</span>
    <button type="button" onClick={() => onChange(Math.min(max, value + 1))} className="grid h-7 w-7 place-items-center rounded-full text-white/60 hover:bg-white/10" aria-label="More"><Plus className="h-3.5 w-3.5" /></button>
  </div>
);

const Segmented = ({ options, value, onChange }) => (
  <div className="flex rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
    {options.map(([k, label]) => (
      <button key={k} type="button" onClick={() => onChange(k)}
        className={cn('flex-1 rounded-full py-1.5 text-[11.5px] font-medium uppercase tracking-[0.12em] transition-colors',
          value === k ? 'bg-brass-400 text-forest-950' : 'text-white/50 hover:text-white/80')}>
        {label}
      </button>
    ))}
  </div>
);

const Chips = ({ items, onPick }) => (
  <div className="flex flex-wrap gap-1.5">
    {items.map((i) => (
      <button key={i.label} type="button" onClick={() => onPick(i)}
        className="rounded-full border border-white/[0.08] px-3 py-1.5 text-[11.5px] text-white/60 transition-colors hover:border-brass-400/30 hover:text-white">
        {i.label}
      </button>
    ))}
  </div>
);

const Swap = ({ onClick }) => (
  <div className="-my-1 flex justify-center">
    <button type="button" onClick={onClick} className="z-10 grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-forest-800 text-brass-300 hover:bg-forest-700" aria-label="Swap">
      <ArrowLeftRight className="h-3.5 w-3.5 rotate-90" />
    </button>
  </div>
);

/* ── panels ─────────────────────────────────────────────────────────────── */
function FlightsPanel({ ask }) {
  const [trip, setTrip] = useState('oneway');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(inDays(7));
  const [ret, setRet] = useState(inDays(12));
  const [pax, setPax] = useState(1);
  const [cls, setCls] = useState('Economy');
  const submit = () => ask(
    `Find ${cls.toLowerCase()} flights from ${from} to ${to} on ${nice(date)} for ${pax} ${pax > 1 ? 'passengers' : 'passenger'}`
    + (trip === 'round' ? `, returning ${nice(ret)}` : '') + '. Show the cheapest and fastest.',
  );
  return {
    valid: from && to,
    submit,
    label: 'Search flights',
    body: (
      <>
        <Segmented options={[['round', 'Round trip'], ['oneway', 'One way']]} value={trip} onChange={setTrip} />
        <Label>Route</Label>
        <Field placeholder="From — DEL, BOM, BLR…" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Swap onClick={() => { setFrom(to); setTo(from); }} />
        <Field placeholder="To — GOI, IXL, COK…" value={to} onChange={(e) => setTo(e.target.value)} />
        <Label>Dates</Label>
        <div className={cn('grid gap-2', trip === 'round' ? 'grid-cols-2' : 'grid-cols-1')}>
          <Field icon={null} type="date" value={date} min={inDays(0)} onChange={(e) => setDate(e.target.value)} />
          {trip === 'round' && <Field icon={null} type="date" value={ret} min={date} onChange={(e) => setRet(e.target.value)} />}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><Label>Passengers</Label><Stepper value={pax} onChange={setPax} max={9} /></div>
          <div>
            <Label>Class</Label>
            <select value={cls} onChange={(e) => setCls(e.target.value)} className="w-full rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-[13px] text-white [color-scheme:dark] focus:outline-none">
              {['Economy', 'Premium economy', 'Business'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <Label>Popular routes</Label>
        <Chips items={[['Delhi', 'Goa'], ['Mumbai', 'Leh'], ['Bengaluru', 'Kochi'], ['Delhi', 'Srinagar'], ['Kolkata', 'Bagdogra']].map(([a, b]) => ({ label: `${a} → ${b}`, a, b }))}
          onPick={(i) => { setFrom(i.a); setTo(i.b); }} />
      </>
    ),
    foot: 'Fares in ₹ · estimates until you open the airline site',
  };
}

function StaysPanel({ ask }) {
  const [place, setPlace] = useState('');
  const [inD, setIn] = useState(inDays(7));
  const [outD, setOut] = useState(inDays(9));
  const [guests, setGuests] = useState(2);
  const [kind, setKind] = useState('any');
  const nights = Math.max(1, Math.round((new Date(outD) - new Date(inD)) / 864e5));
  return {
    valid: !!place,
    label: 'Find stays',
    submit: () => ask(`Find ${kind === 'any' ? 'stays' : `${kind}s`} in ${place} from ${nice(inD)} to ${nice(outD)} (${nights} nights) for ${guests} ${guests > 1 ? 'people' : 'person'}. What's best value for us and how much per person?`),
    body: (
      <>
        <Label>Destination</Label>
        <Field placeholder="City, area or landmark" value={place} onChange={(e) => setPlace(e.target.value)} />
        <Label>Stay dates</Label>
        <div className="grid grid-cols-2 gap-2">
          <Field icon={null} type="date" value={inD} min={inDays(0)} onChange={(e) => setIn(e.target.value)} />
          <Field icon={null} type="date" value={outD} min={inD} onChange={(e) => setOut(e.target.value)} />
        </div>
        <Label>Guests</Label>
        <Stepper value={guests} onChange={setGuests} max={12} />
        <Label>Type</Label>
        <Segmented options={[['any', 'Any'], ['hotel', 'Hotel'], ['homestay', 'Homestay'], ['hostel', 'Hostel']]} value={kind} onChange={setKind} />
      </>
    ),
    foot: 'Heritage hotels to homestays · split per person',
  };
}

function TrainsPanel({ ask }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(inDays(7));
  const [pax, setPax] = useState(1);
  return {
    valid: from && to,
    label: 'Find trains',
    submit: () => ask(`Trains from ${from} to ${to} on ${nice(date)} for ${pax} ${pax > 1 ? 'people' : 'person'} — which one should I take?`),
    body: (
      <>
        <Label>Route</Label>
        <Field placeholder="From — Delhi, NDLS…" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Swap onClick={() => { setFrom(to); setTo(from); }} />
        <Field placeholder="To — Jaipur, JP…" value={to} onChange={(e) => setTo(e.target.value)} />
        <Label>Date of journey</Label>
        <Field icon={null} type="date" value={date} min={inDays(0)} onChange={(e) => setDate(e.target.value)} />
        <Label>Passengers</Label>
        <Stepper value={pax} onChange={setPax} max={6} />
      </>
    ),
    foot: 'Classes, fares and availability',
  };
}

function RoutesPanel({ ask }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [bus, setBus] = useState('');
  return {
    valid: (from && to) || bus,
    label: 'Find the best way',
    submit: () => (from && to
      ? ask(`What's the cheapest and the fastest way to get from ${from} to ${to}?`)
      : ask(`Which city buses run near ${bus}?`)),
    body: (
      <>
        <Label>Between two places</Label>
        <Field placeholder="From" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Swap onClick={() => { setFrom(to); setTo(from); }} />
        <Field placeholder="To" value={to} onChange={(e) => setTo(e.target.value)} />
        <Label>Or city buses near</Label>
        <Field placeholder="e.g. Connaught Place, Delhi" value={bus} onChange={(e) => setBus(e.target.value)} />
      </>
    ),
    foot: 'Road distance · auto, cab, bus, train and flight compared',
  };
}

function WeatherPanel({ ask }) {
  const [place, setPlace] = useState('');
  const [mode, setMode] = useState('now');
  return {
    valid: !!place,
    label: mode === 'now' ? 'Check weather' : 'Best time to go',
    submit: () => ask(mode === 'now' ? `How's the weather in ${place} this week, and what should I pack?` : `When is the best time to visit ${place}?`),
    body: (
      <>
        <Segmented options={[['now', 'This week'], ['season', 'Best season']]} value={mode} onChange={setMode} />
        <Label>Place</Label>
        <Field placeholder="City or region" value={place} onChange={(e) => setPlace(e.target.value)} />
        <Label>Try</Label>
        <Chips items={['Manali', 'Goa', 'Munnar', 'Leh', 'Jaisalmer'].map((p) => ({ label: p }))} onPick={(i) => setPlace(i.label)} />
      </>
    ),
    foot: 'Live forecast by Open-Meteo',
  };
}

const EMERGENCY = [['All emergencies', '112'], ['Police', '100'], ['Ambulance', '108'], ['Women helpline', '1091'], ['Tourist helpline', '1363'], ['Railway', '139']];

function SafetyPanel({ ask }) {
  const [place, setPlace] = useState('');
  return {
    valid: !!place,
    label: 'Safety check',
    submit: () => ask(`Is ${place} safe for travellers? Give me nearby police, hospitals and local tips.`),
    body: (
      <>
        <Label>Emergency numbers</Label>
        <div className="grid grid-cols-2 gap-1.5">
          {EMERGENCY.map(([s, n]) => (
            <a key={n} href={`tel:${n}`} className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 hover:bg-white/[0.06]">
              <span className="text-[11.5px] text-white/55">{s}</span>
              <span className="flex items-center gap-1 text-[13px] font-medium text-brass-300"><Phone className="h-3 w-3" />{n}</span>
            </a>
          ))}
        </div>
        <Label>Check a place</Label>
        <Field placeholder="Where are you going?" value={place} onChange={(e) => setPlace(e.target.value)} />
      </>
    ),
    foot: 'In danger? Dial 112 first.',
  };
}

function BudgetPanel({ ask }) {
  const [total, setTotal] = useState('30000');
  const [people, setPeople] = useState(2);
  const [days, setDays] = useState(4);
  const [style, setStyle] = useState('standard');
  return {
    valid: Number(total) > 0,
    label: 'Split my budget',
    submit: () => ask(`Split a ₹${Number(total).toLocaleString('en-IN')} trip budget for ${people} people over ${days} days, ${style} style. How much each, per day?`),
    body: (
      <>
        <Label>Total budget (₹)</Label>
        <Field icon={Wallet} inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value.replace(/[^\d]/g, ''))} />
        <div className="grid grid-cols-2 gap-2">
          <div><Label>People</Label><Stepper value={people} onChange={setPeople} max={20} /></div>
          <div><Label>Days</Label><Stepper value={days} onChange={setDays} max={30} /></div>
        </div>
        <Label>Style</Label>
        <Segmented options={[['backpacker', 'Backpacker'], ['standard', 'Standard'], ['luxury', 'Luxury']]} value={style} onChange={setStyle} />
      </>
    ),
    foot: 'Stay, food, transport, activities and a buffer',
  };
}

function ToursPanel({ ask, openVoice }) {
  const [place, setPlace] = useState('');
  const [group, setGroup] = useState('all');
  const matches = searchPlaces(place, group);
  const exact = ALL_PLACES.some((p) => p.name === place);
  return {
    valid: !!place,
    label: 'Open 360° view',
    submit: () => ask(`Show me ${place} in 360°`),
    extra: place ? (
      <button type="button" onClick={() => openVoice(place)} className="mt-2 flex w-full items-center justify-center gap-2 rounded-full border border-brass-400/30 py-3 text-[13px] text-brass-300 hover:bg-brass-400/10">
        <Mic className="h-4 w-4" /> Tour it live with Safar's voice
      </button>
    ) : null,
    body: (
      <>
        <Label>Place</Label>
        <Field icon={Orbit} placeholder="Any landmark, town, trek or beach" value={place} onChange={(e) => setPlace(e.target.value)} />
        <Label>Browse {ALL_PLACES.length}+ places</Label>
        <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1 pb-1">
          {[{ key: 'all', label: 'All' }, ...PLACE_GROUPS].map((g) => (
            <button key={g.key} type="button" onClick={() => setGroup(g.key)}
              className={cn('shrink-0 rounded-full px-2.5 py-1 text-[11px] transition-colors',
                group === g.key ? 'bg-brass-400 text-forest-950' : 'border border-white/[0.08] text-white/55 hover:text-white')}>
              {g.label}
            </button>
          ))}
        </div>
        <div className="space-y-px">
          {(exact ? searchPlaces('', group) : matches).slice(0, 60).map((p) => (
            <button key={`${p.name}-${p.group}`} type="button" onClick={() => setPlace(p.name)}
              className={cn('flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04]',
                place === p.name && 'bg-brass-400/10')}>
              <span className="text-[12.5px] text-white/85">{p.name}</span>
              <span className="text-[10.5px] text-white/35">{p.state}</span>
            </button>
          ))}
          {!exact && matches.length === 0 && (
            <div className="px-2.5 py-2 text-[12px] text-white/40">Not in the list — Safar will still look it up.</div>
          )}
        </div>
      </>
    ),
    foot: 'Real open-licence imagery — 360° where it exists, wide panoramas otherwise',
  };
}

function CabPanel({ ask }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [city, setCity] = useState('');
  return {
    valid: from && to,
    submit: () => ask(`Get me a cab from ${from} to ${to}${city ? ` in ${city}` : ''} — open Uber/Ola with the places filled in.`),
    label: 'Get cab options',
    body: (
      <>
        <Label>Pickup</Label>
        <Field placeholder="e.g. New Delhi railway station" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Swap onClick={() => { setFrom(to); setTo(from); }} />
        <Label>Drop</Label>
        <Field placeholder="Your hotel's name and area" value={to} onChange={(e) => setTo(e.target.value)} />
        <Label>City</Label>
        <Field placeholder="Helps find the right hotel" value={city} onChange={(e) => setCity(e.target.value)} />
        <Label>Common rides</Label>
        <Chips items={[['Goa airport', 'Calangute'], ['Jaipur Junction', 'Hawa Mahal'], ['Varanasi Junction', 'Assi Ghat'], ['Bengaluru airport', 'MG Road']]
          .map(([a, b]) => ({ label: `${a} → ${b}`, a, b }))} onPick={(i) => { setFrom(i.a); setTo(i.b); }} />
      </>
    ),
    foot: 'Uber & Ola open with pickup and drop filled in · fares are estimates',
  };
}

function RailPanel({ ask }) {
  const [mode, setMode] = useState('live');
  const [value, setValue] = useState('');
  const [hours, setHours] = useState(2);
  const prompts = {
    live: () => `Where is train ${value} right now? Is it late?`,
    pnr: () => `Check my PNR status: ${value}`,
    schedule: () => `Show the full timetable of train ${value}`,
    station: () => `Which trains arrive at ${value} station in the next ${hours} hours?`,
  };
  const holders = { live: '12951 or Mumbai Rajdhani', pnr: '10-digit PNR', schedule: 'Train number or name', station: 'Station, e.g. Howrah or NDLS' };
  return {
    valid: mode === 'pnr' ? value.replace(/\D/g, '').length === 10 : value.trim(),
    submit: () => ask(prompts[mode]()),
    label: 'Check',
    body: (
      <>
        <Segmented options={[['live', 'Live'], ['pnr', 'PNR'], ['schedule', 'Route'], ['station', 'Station']]} value={mode} onChange={setMode} />
        <Label>{mode === 'pnr' ? 'PNR' : mode === 'station' ? 'Station' : 'Train'}</Label>
        <Field icon={TrainFront} placeholder={holders[mode]} value={value} onChange={(e) => setValue(e.target.value)}
          inputMode={mode === 'pnr' ? 'numeric' : undefined} />
        {mode === 'station' && <><Label>Next hours</Label><Stepper value={hours} onChange={setHours} max={8} /></>}
      </>
    ),
    foot: 'Live from IRCTC · your PNR is only sent to look it up',
  };
}

function PrepPanel({ ask }) {
  const [place, setPlace] = useState('');
  const [date, setDate] = useState(inDays(14));
  const [days, setDays] = useState(4);
  const [how, setHow] = useState('train');
  const [train, setTrain] = useState('');
  return {
    valid: place,
    submit: () => ask(`I'm going to ${place} on ${nice(date)} for ${days} days by ${how}. Make my pre-trip checklist, `
      + `tell me the festivals and food there, and check alerts${train ? ` including train/flight ${train}` : ''}.`),
    label: 'Prepare my trip',
    body: (
      <>
        <Label>Destination</Label>
        <Field placeholder="e.g. Tawang, Kedarnath, Goa" value={place} onChange={(e) => setPlace(e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <div><Label>Start</Label><Field icon={null} type="date" value={date} min={inDays(0)} onChange={(e) => setDate(e.target.value)} /></div>
          <div><Label>Days</Label><Stepper value={days} onChange={setDays} max={30} /></div>
        </div>
        <Label>Getting there</Label>
        <Segmented options={[['train', 'Train'], ['flight', 'Flight'], ['bus', 'Bus'], ['car', 'Car']]} value={how} onChange={setHow} />
        <Label>Train or flight number (optional)</Label>
        <Field placeholder="12951 or 6E2134 — for live delay" value={train} onChange={(e) => setTrain(e.target.value)} />
      </>
    ),
    foot: 'Permits, packing, festivals, weather warnings and delays',
  };
}

export const PANELS = {
  flights: { title: 'Flights', sub: 'Fares in ₹', icon: Plane, use: FlightsPanel },
  rail: { title: 'Train status & PNR', sub: 'Live position, PNR, timetable', icon: TrainFront, use: RailPanel },
  cab: { title: 'Cab to hotel', sub: 'Uber, Ola, Rapido links', icon: Car, use: CabPanel },
  prep: { title: 'Trip prep', sub: 'Checklist, culture, alerts', icon: ListChecks, use: PrepPanel },
  stays: { title: 'Stays', sub: 'Heritage hotels to homestays', icon: BedDouble, use: StaysPanel },
  trains: { title: 'Trains', sub: 'Routes, timings and classes', icon: TrainFront, use: TrainsPanel },
  routes: { title: 'Routes & buses', sub: 'Cheapest and fastest ways', icon: Route, use: RoutesPanel },
  weather: { title: 'Weather & seasons', sub: 'Live forecast', icon: CloudSun, use: WeatherPanel },
  safety: { title: 'Safety & SOS', sub: 'Help nearby', icon: ShieldCheck, use: SafetyPanel },
  budget: { title: 'Budget split', sub: 'Per person, per day', icon: Wallet, use: BudgetPanel },
  tours: { title: '360° tours', sub: 'Look around before you go', icon: Orbit, use: ToursPanel },
};

export function ToolPanel({ id, onClose, ask, openVoice }) {
  const meta = PANELS[id];
  const panel = meta.use({ ask, openVoice });
  const Icon = meta.icon;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-white/[0.06] px-5 py-4">
        <span className="grid h-10 w-10 place-items-center rounded-xl border border-brass-400/20 bg-brass-400/10 text-brass-400"><Icon className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>
        <div className="min-w-0 flex-1">
          <div className="font-heading font-semibold text-[19px] leading-tight text-white">{meta.title}</div>
          <div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.18em] text-white/40"><span className="h-1 w-1 rounded-full bg-brass-400" />{meta.sub}</div>
        </div>
        <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-white/50 hover:text-white" aria-label="Close panel"><X className="h-4 w-4" /></button>
      </div>
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (panel.valid) panel.submit(); }}>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{panel.body}</div>
        <div className="border-t border-white/[0.06] px-5 py-4">
          <button type="submit" disabled={!panel.valid}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-brass-400 py-3 text-[13.5px] font-medium text-forest-950 transition-all hover:bg-brass-300 disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-white/35">
            <Search className="h-4 w-4" /> {panel.label}
          </button>
          {panel.extra}
          <div className="mt-2.5 text-center text-[10px] uppercase tracking-[0.18em] text-white/30">{panel.foot}</div>
        </div>
      </form>
    </div>
  );
}
