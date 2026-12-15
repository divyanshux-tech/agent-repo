import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus, Minus, Pencil, Trash2, MapPin, CalendarDays, Users, Layers, FolderLock, Package, ShieldAlert, Scale, Timer,
  AlertTriangle, Search, LayoutTemplate, SlidersHorizontal, Copy, Printer, FileDown, RotateCcw, ChevronDown, CheckCheck,
  FileText, Shirt, Droplets, Plug, HeartPulse, Wallet, Backpack, Coffee, Sparkles, Wand2, Check, X, Mountain, Waves,
  Landmark, Sun, Briefcase, Car, Telescope, Compass, Contact, Loader2, CloudSun, Mic, Info,
} from 'lucide-react';
import { PageShell } from '../../components/explore/ui';
import { IMG } from '../../components/brand/media';

const HERO = IMG.ladakhRoad(1600);
import { API_URL } from '../../lib/api';
import {
  CATEGORIES, PRIORITY, NEXT_PRIORITY, TRIP_TYPES, TEMPLATES, SEASON_LABEL, seasonOf, generate, loadTrips, saveTrips,
  grams, kg, whatsappText,
} from '../../lib/checklist';
import { cn } from '../../utils/cn';

/* /checklist — pack for the place, not for the guesswork. A rules engine builds the list from the trip
   (type, terrain, season, who's going); Safar's trip_checklist tool adds what's true right now: permits,
   real altitude and the month's weather. Trips live on this device. */

const CAT_ICON = { documents: FileText, clothing: Shirt, toiletries: Droplets, electronics: Plug, health: HeartPulse, money: Wallet, gear: Backpack, food: Coffee, misc: Sparkles };
const TYPE_ICON = { trek: Mountain, beach: Waves, heritage: Landmark, pilgrimage: Sun, business: Briefcase, roadtrip: Car, wildlife: Telescope, general: Compass };
const EMPTY = { name: '', dest: '', type: 'general', date: '', days: 4, adults: 2, children: 0, women: false };
const uid = () => Math.random().toString(36).slice(2, 10);

const travellersOf = (f) => (Number(f.children) > 0 ? 'family_kids' : Number(f.adults) === 1 ? 'solo' : Number(f.adults) === 2 ? 'couple' : 'friends');

/* Safar's live notes for the trip: permits, altitude, the month's weather (via the trip_checklist tool) */
async function liveNotes(form) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`${API_URL}/api/v2/guide/tools/trip_checklist`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
      body: JSON.stringify({ destination: form.dest, start_date: form.date || undefined, days: Number(form.days) || 4, travellers: travellersOf(form) }),
    });
    if (!res.ok) return null;
    const j = await res.json();
    return j.data || null;
  } catch { return null; } finally { clearTimeout(t); }
}

function notesFrom(data, form) {
  const notes = [{ icon: 'id', title: 'Carry physical ID copies', body: 'Indian hotels, homestays and checkposts still ask for a printed photo-ID copy at check-in, and network coverage is not guaranteed. Carry two photocopies per traveller plus four passport photos for permits and SIM cards.' }];
  if (!data) return notes;
  const sec = (title) => (data.sections || []).find((s) => s.title === title)?.items.map((i) => i.text) || [];
  sec('Documents & permits').filter((t) => /permit|registration|ILP|slot|PNR|check-in|FASTag|RC/i.test(t))
    .forEach((t) => notes.push({ icon: /permit|registration|ILP|slot/i.test(t) ? 'alert' : 'doc', title: t.split(/[—:(]/)[0].trim(), body: t }));
  sec('Health').filter((t) => /altitude|Elders|Kids/i.test(t)).forEach((t) => notes.push({ icon: 'health', title: t.split(/[:—(]/)[0].trim(), body: t }));
  const packing = sec('Packing');
  if (packing.length) notes.push({ icon: 'weather', title: `Weather in ${data.month} at ${data.destination}`, body: packing.slice(0, 4).join(' · ') });
  sec('Money').slice(1).forEach((t) => notes.push({ icon: 'money', title: 'Cash and network', body: t }));
  if (data.elevation_m >= 2500) notes.push({ icon: 'alert', title: `High altitude · about ${Math.round(data.elevation_m)} m`, body: 'Plan a full rest day on arrival. Headache, nausea or breathlessness that gets worse means go down.' });
  if (!form.date) notes.push({ icon: 'info', title: 'Add a departure date', body: 'With a date, the list follows that month’s weather and the countdown starts.' });
  return notes.slice(0, 7);
}
const NOTE_ICON = { id: Contact, alert: AlertTriangle, doc: FileText, health: HeartPulse, weather: CloudSun, money: Wallet, info: Info };

export default function ChecklistPage() {
  const [params] = useSearchParams();
  const [trips, setTrips] = useState(loadTrips);
  const [activeId, setActiveId] = useState(() => loadTrips()[0]?.id || null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null); // trip id being edited, or null for a new one
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [closed, setClosed] = useState({});
  const [adding, setAdding] = useState(false);
  const [templates, setTemplates] = useState(false);
  const [toast, setToast] = useState('');
  const formRef = useRef(null);

  useEffect(() => saveTrips(trips), [trips]);
  const trip = trips.find((t) => t.id === activeId) || null;
  const update = (fn) => setTrips((all) => all.map((t) => (t.id === activeId ? fn(t) : t)));
  const say = (m) => { setToast(m); setTimeout(() => setToast(''), 2200); };

  // ?to=Leh&date=…&days=… (from the chat card, Plan a trip, destination pages) opens a filled form
  useEffect(() => {
    const to = params.get('to');
    if (!to) return;
    openForm(null, { ...EMPTY, name: `Trip to ${to.split(',')[0]}`, dest: to, date: params.get('date') || '', days: Number(params.get('days')) || 4 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function openForm(id, preset) {
    const t = id ? trips.find((x) => x.id === id) : null;
    setEditing(id);
    setForm(preset || (t ? { name: t.name, dest: t.dest, type: t.type, date: t.date, days: t.days, adults: t.adults, children: t.children, women: t.women } : EMPTY));
    setFormOpen(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  async function submit(e) {
    e?.preventDefault();
    if (!form.dest.trim()) return;
    setBusy(true);
    const data = await liveNotes(form);
    const cfg = { ...form, altitude_m: data?.elevation_m || 0 };
    const fresh = generate(cfg);
    const base = { ...form, name: form.name.trim() || `Trip to ${form.dest.split(',')[0]}`, notes: notesFrom(data, form), state: data?.state || '', live: Boolean(data) };
    if (editing) {
      // keep ticks and the traveller's own items; regenerate the rest
      setTrips((all) => all.map((t) => {
        if (t.id !== editing) return t;
        const done = new Set(t.items.filter((i) => i.done).map((i) => i.name));
        const custom = t.items.filter((i) => i.custom);
        return { ...t, ...base, items: [...fresh.map((i) => ({ ...i, done: done.has(i.name) })), ...custom] };
      }));
      setActiveId(editing);
    } else {
      const t = { id: uid(), created: Date.now(), ...base, items: fresh };
      setTrips((all) => [t, ...all]);
      setActiveId(t.id);
    }
    setBusy(false);
    setFormOpen(false);
    setFilter('all');
  }

  const items = trip?.items || [];
  const stats = useMemo(() => {
    const done = items.filter((i) => i.done);
    const crit = items.filter((i) => i.pr === 'critical');
    const docs = items.filter((i) => i.cat === 'documents');
    const days = trip?.date ? Math.ceil((new Date(trip.date) - new Date(new Date().toDateString())) / 86400000) : null;
    return {
      pct: items.length ? Math.round((done.length / items.length) * 100) : 0, done: done.length, total: items.length,
      critDone: crit.filter((i) => i.done).length, crit: crit.length, weight: grams(items), packed: grams(done),
      docsDone: docs.filter((i) => i.done).length, docs: docs.length, days,
    };
  }, [items, trip?.date]);

  const shown = items.filter((i) => {
    if (filter === 'todo' && i.done) return false;
    if (filter === 'critical' && i.pr !== 'critical') return false;
    if (filter === 'documents' && i.cat !== 'documents') return false;
    return !q || i.name.toLowerCase().includes(q.toLowerCase());
  });

  const setItem = (id, patch) => update((t) => ({ ...t, items: t.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const delItem = (id) => update((t) => ({ ...t, items: t.items.filter((i) => i.id !== id) }));
  const markAll = (cat) => update((t) => {
    const all = t.items.filter((i) => i.cat === cat).every((i) => i.done);
    return { ...t, items: t.items.map((i) => (i.cat === cat ? { ...i, done: !all } : i)) };
  });
  const delTrip = (id) => {
    if (!window.confirm('Delete this trip and its list?')) return;
    setTrips((all) => all.filter((t) => t.id !== id));
    if (id === activeId) setActiveId(trips.find((t) => t.id !== id)?.id || null);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(whatsappText(trip)); say('Copied. Paste it into WhatsApp.'); } catch { say('Copy failed. Try Print instead.'); } };

  const showForm = formOpen || !trips.length;

  return (
    <PageShell search={false}>
      <style>{'@media print { header, footer, .no-print { display:none !important } body { background:#fff } .print-area { color:#000 !important } }'}</style>
      <div className="bg-pine-950 text-white">
        {/* hero */}
        <section className="no-print relative overflow-hidden px-5 pb-20 pt-20 text-center sm:px-8">
          <div className="absolute inset-0 bg-cover bg-center opacity-25" style={{ backgroundImage: `url(${HERO})` }} />
          <div className="absolute inset-0 bg-gradient-to-b from-pine-950/50 via-pine-950/70 to-pine-950" />
          <div className="relative mx-auto max-w-[880px]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-zest-300">• Pre-trip · packing intelligence •</p>
            <h1 className="mt-6 text-[44px] font-medium leading-[1.02] tracking-tight sm:text-[68px]">
              Pack for the place,<br /><span className="font-heading font-semibold text-zest-300">not for the guesswork</span>
            </h1>
            <p className="mx-auto mt-6 max-w-[680px] text-[16px] font-light leading-relaxed text-white/70">
              Tell Safar where you are going, when, and with whom. It reads the terrain, the season and your travelling party, then builds the list.
              Diamox for Ladakh in January, dry bags for a Kerala monsoon, modest cover for a Kedarnath yatra.
            </p>
          </div>
        </section>

        <section className="mx-auto grid max-w-[1320px] gap-8 px-5 pb-24 sm:px-8 lg:grid-cols-[300px_1fr]">
          {/* trip rail */}
          <aside className="no-print">
            <p className="mb-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-zest-300">Trips · {trips.length}<span className="h-px flex-1 border-t border-dashed border-white/15" /></p>
            <div className="space-y-3 lg:sticky lg:top-24">
              {trips.map((t) => {
                const done = t.items.filter((i) => i.done).length;
                return (
                  <div key={t.id} className={cn('group rounded-[20px] border p-4 transition', t.id === activeId && !formOpen ? 'border-zest-400/50 bg-zest-400/[0.06]' : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20')}>
                    <div className="flex items-start justify-between gap-2">
                      <button onClick={() => { setActiveId(t.id); setFormOpen(false); }} className="min-w-0 flex-1 text-left">
                        <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/50"><MapPin className="h-3 w-3" />{t.dest.split(',')[0]}</p>
                        <p className={cn('mt-1.5 truncate font-heading font-semibold text-[20px]', t.id === activeId ? 'text-zest-300' : 'text-white')}>{t.name}</p>
                        <p className="mt-0.5 text-[11.5px] tracking-wide text-white/45">{t.date ? new Date(t.date).toDateString().slice(4) : 'Date not set'}</p>
                      </button>
                      <div className="flex gap-1">
                        <button onClick={() => openForm(t.id)} aria-label="Edit trip" className="rounded-full p-1.5 text-white/45 hover:text-white"><Pencil className="h-3.5 w-3.5" /></button>
                        <button onClick={() => delTrip(t.id)} aria-label="Delete trip" className="rounded-full p-1.5 text-white/45 hover:text-clay-400"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                    <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-zest-400 transition-all" style={{ width: `${t.items.length ? (done / t.items.length) * 100 : 0}%` }} /></div>
                    <p className="mt-2 text-[11px] tracking-wide text-white/45">{done}/{t.items.length} packed</p>
                  </div>
                );
              })}
              <button onClick={() => openForm(null)} className="flex w-full items-center justify-center gap-2 rounded-[20px] border border-dashed border-white/15 py-8 text-[14px] text-white/75 hover:border-zest-400/50 hover:text-white">
                <Plus className="h-4 w-4" />New trip
              </button>
              <button onClick={() => setTemplates((v) => !v)} className="flex w-full items-center justify-center gap-2 rounded-full border border-white/10 py-2.5 text-[12.5px] text-white/65 hover:text-white">
                <LayoutTemplate className="h-3.5 w-3.5" />Start from a template
              </button>
            </div>
          </aside>

          <div className="min-w-0">
            {templates && (
              <div className="no-print mb-8 rounded-[24px] border border-white/[0.08] bg-white/[0.02] p-5">
                <div className="mb-4 flex items-center justify-between"><p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-zest-300">Templates</p>
                  <button onClick={() => setTemplates(false)} aria-label="Close"><X className="h-4 w-4 text-white/50" /></button></div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {TEMPLATES.map((t) => {
                    const Icon = TYPE_ICON[t.type];
                    const d = new Date(); const year = d.getMonth() > t.month ? d.getFullYear() + 1 : d.getFullYear();
                    return (
                      <button key={t.name} onClick={() => { setTemplates(false); openForm(null, { ...EMPTY, name: t.name, dest: t.dest, type: t.type, days: t.days, date: `${year}-${String(t.month + 1).padStart(2, '0')}-10` }); }}
                        className="rounded-2xl border border-white/[0.08] bg-pine-900/60 p-4 text-left transition hover:border-zest-400/40">
                        <Icon className="h-5 w-5 text-zest-300" />
                        <p className="mt-3 text-[14.5px] font-medium">{t.name}</p>
                        <p className="mt-1 text-[12px] font-light text-white/55">{t.blurb}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {showForm ? (
              <form ref={formRef} onSubmit={submit} className="no-print scroll-mt-24 rounded-[28px] border border-white/[0.08] bg-white/[0.02] p-6 sm:p-9">
                {!trips.length && !formOpen && (
                  <div className="mb-10 text-center">
                    <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-zest-400/30 bg-zest-400/[0.06]"><Package className="h-7 w-7 text-zest-300" /></span>
                    <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.26em] text-zest-300">• - - - Nothing packed yet - - - •</p>
                    <h2 className="mt-4 font-heading font-semibold text-[36px] leading-tight sm:text-[44px]">Your first list is one form away</h2>
                  </div>
                )}
                {formOpen && <h2 className="mb-6 font-heading font-semibold text-[30px]">{editing ? 'Trip details' : 'A new trip'}</h2>}
                <Field label="Trip name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Winter run to Ladakh" className={inputCls} /></Field>
                <Field label="Destination"><input required value={form.dest} onChange={(e) => setForm({ ...form, dest: e.target.value })} placeholder="Leh, Ladakh" className={inputCls} /></Field>
                <Field label="Trip type">
                  <div className="flex flex-wrap gap-2.5">
                    {TRIP_TYPES.map((t) => {
                      const Icon = TYPE_ICON[t.id];
                      return (
                        <button key={t.id} type="button" onClick={() => setForm({ ...form, type: t.id })}
                          className={cn('flex items-center gap-2 rounded-full border px-4 py-2.5 text-[14px] transition', form.type === t.id ? 'border-zest-400/70 bg-zest-400/10 text-zest-300' : 'border-white/10 text-white/75 hover:border-white/25 hover:text-white')}>
                          <Icon className="h-4 w-4" />{t.label}
                        </button>
                      );
                    })}
                  </div>
                </Field>
                <div className="grid gap-x-5 sm:grid-cols-2">
                  <Field label="Departure date"><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={cn(inputCls, '[color-scheme:dark]')} /></Field>
                  <Field label="Duration (days)"><input type="number" min={1} max={60} value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} className={inputCls} /></Field>
                  <Field label="Adults"><input type="number" min={1} max={20} value={form.adults} onChange={(e) => setForm({ ...form, adults: e.target.value })} className={inputCls} /></Field>
                  <Field label="Children"><input type="number" min={0} max={20} value={form.children} onChange={(e) => setForm({ ...form, children: e.target.value })} className={inputCls} /></Field>
                </div>
                <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
                  <input type="checkbox" checked={form.women} onChange={(e) => setForm({ ...form, women: e.target.checked })} className="mt-1 h-4 w-4 accent-[#D7EE4E]" />
                  <span><span className="block text-[15px]">Women travelling in this group</span>
                    <span className="mt-0.5 block text-[13px] font-light text-white/55">Adds sanitary supplies, a stole and a personal safety alarm, which remote stops rarely carry.</span></span>
                </label>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={busy || !form.dest.trim()} className="flex items-center gap-2 rounded-full bg-zest-400 px-7 py-4 text-[15px] font-medium text-pine-950 shadow-[0_10px_40px_-12px_rgba(215,238,78,0.6)] hover:bg-zest-300 disabled:opacity-60">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}{busy ? 'Reading the season and terrain…' : editing ? 'Update my checklist' : 'Generate my checklist'}
                  </button>
                  {trips.length > 0 && <button type="button" onClick={() => setFormOpen(false)} className="rounded-full border border-white/15 px-7 py-4 text-[15px] hover:bg-white/[0.05]">Cancel</button>}
                </div>
              </form>
            ) : trip && (
              <div className="print-area">
                {/* header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-heading font-semibold text-[40px] leading-tight">{trip.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-white/55">
                      <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{trip.dest}</span>
                      <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{trip.date ? new Date(trip.date).toDateString().slice(4) : 'Date not set'} · {trip.days}d</span>
                      <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{trip.adults} adult{trip.adults > 1 ? 's' : ''}{Number(trip.children) ? ` · ${trip.children} child${trip.children > 1 ? 'ren' : ''}` : ''}</span>
                      <span className="flex items-center gap-1.5 text-zest-300"><Layers className="h-3.5 w-3.5" />{TRIP_TYPES.find((t) => t.id === trip.type)?.label}</span>
                      {trip.date && <span className="flex items-center gap-1.5"><CloudSun className="h-3.5 w-3.5" />{SEASON_LABEL[seasonOf(new Date(trip.date).getMonth())]}</span>}
                    </div>
                  </div>
                  <Link to="/vault" className="no-print flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-white/70 hover:text-white">
                    <FolderLock className="h-3.5 w-3.5" />{stats.docsDone}/{stats.docs} docs · Vault
                  </Link>
                </div>

                {/* readiness */}
                <div className="mt-6 grid gap-5 rounded-[28px] border border-white/[0.08] bg-white/[0.02] p-6 lg:grid-cols-[180px_1fr]">
                  <Ring pct={stats.pct} />
                  <div className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      <Stat icon={Package} label="Items" value={`${stats.done}/${stats.total}`} sub={`${stats.total - stats.done} to go`} />
                      <Stat icon={ShieldAlert} label="Critical" value={`${stats.critDone}/${stats.crit}`} sub={stats.crit - stats.critDone ? `${stats.crit - stats.critDone} must-haves left` : 'All must-haves in'} hot={stats.crit - stats.critDone > 0} />
                      <Stat icon={Scale} label="Est. weight" value={kg(stats.weight)} sub={`${kg(stats.packed)} in the bag`} />
                      <Stat icon={Timer} label="Countdown" value={stats.days == null ? '—' : stats.days < 0 ? 'Done' : stats.days === 0 ? 'Today' : `${stats.days}d`} sub={stats.days == null ? 'No date set' : stats.days < 0 ? 'Trip has started' : 'until departure'} />
                    </div>
                    {stats.crit - stats.critDone > 0 ? (
                      <div className="flex gap-3 rounded-2xl border border-white/[0.08] bg-pine-900/50 p-4">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-zest-300" />
                        <div><p className="font-heading font-semibold text-[19px]">{stats.crit - stats.critDone} critical item{stats.crit - stats.critDone > 1 ? 's' : ''} still unpacked</p>
                          <p className="mt-0.5 text-[13.5px] font-light text-white/60">These are the things you cannot buy at the destination. Clear them first.</p>
                          <button onClick={() => setFilter('critical')} className="no-print mt-2 text-[12.5px] text-zest-300 hover:underline">Show only critical →</button></div>
                      </div>
                    ) : (
                      <div className="flex gap-3 rounded-2xl border border-zest-400/25 bg-zest-400/[0.05] p-4">
                        <Check className="mt-0.5 h-5 w-5 shrink-0 text-zest-300" />
                        <p className="text-[14px] text-white/80">Every must-have is packed. {stats.pct < 100 ? 'The rest is comfort.' : 'Have a lovely trip.'}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* before you go */}
                {trip.notes?.length > 0 && (
                  <Collapsible title={`Before you go · ${trip.notes.length}`} sub={trip.live ? 'From Safar’s live check: permits, altitude and the month’s weather' : null}>
                    <div className="grid gap-3 md:grid-cols-2">
                      {trip.notes.map((n, i) => {
                        const Icon = NOTE_ICON[n.icon] || Info;
                        return (
                          <div key={i} className="flex gap-3 rounded-[20px] border border-white/[0.08] bg-white/[0.02] p-5">
                            <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', n.icon === 'alert' ? 'text-clay-400' : 'text-white/60')} />
                            <div><p className="font-heading font-semibold text-[18px] leading-snug">{n.title}</p><p className="mt-1.5 text-[13.5px] font-light leading-relaxed text-white/65">{n.body}</p></div>
                          </div>
                        );
                      })}
                    </div>
                  </Collapsible>
                )}

                {/* toolbar */}
                <div className="no-print mt-8 flex flex-wrap items-center gap-3">
                  <div className="flex rounded-full border border-white/10 p-1">
                    {[['all', 'All'], ['todo', 'To pack'], ['critical', 'Critical'], ['documents', 'Documents']].map(([k, l]) => (
                      <button key={k} onClick={() => setFilter(k)} className={cn('rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em]', filter === k ? 'bg-zest-400 text-pine-950' : 'text-white/55 hover:text-white')}>{l}</button>
                    ))}
                  </div>
                  <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-full border border-white/10 px-4 py-2.5">
                    <Search className="h-4 w-4 text-white/40" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this list" className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-white/35" />
                  </div>
                </div>
                <div className="no-print mt-3 flex flex-wrap gap-2">
                  <Tool icon={Plus} onClick={() => setAdding((v) => !v)}>Add item</Tool>
                  <Tool icon={LayoutTemplate} onClick={() => setTemplates(true)}>Templates</Tool>
                  <Tool icon={SlidersHorizontal} onClick={() => openForm(trip.id)}>Trip details</Tool>
                  <Tool icon={Copy} onClick={copy}>Copy for WhatsApp</Tool>
                  <Tool icon={Printer} onClick={() => window.print()}>Print</Tool>
                  <Tool icon={FileDown} onClick={() => { say('Choose “Save as PDF” in the print dialog'); setTimeout(() => window.print(), 300); }}>PDF</Tool>
                  <Tool icon={RotateCcw} onClick={() => window.confirm('Untick everything?') && update((t) => ({ ...t, items: t.items.map((i) => ({ ...i, done: false })) }))}>Reset</Tool>
                </div>
                {adding && <AddItem onAdd={(it) => { update((t) => ({ ...t, items: [...t.items, { ...it, id: uid(), done: false, custom: true }] })); setAdding(false); say('Added'); }} onCancel={() => setAdding(false)} />}

                {/* categories */}
                <div className="mt-6 space-y-5">
                  {CATEGORIES.map((c) => {
                    const list = shown.filter((i) => i.cat === c.id).sort((a, b) => PRIORITY[b.pr].rank - PRIORITY[a.pr].rank || a.name.localeCompare(b.name));
                    const all = items.filter((i) => i.cat === c.id);
                    if (!list.length) return null;
                    const done = all.filter((i) => i.done).length;
                    const Icon = CAT_ICON[c.id];
                    const isClosed = closed[c.id];
                    return (
                      <section key={c.id} className="rounded-[28px] border border-white/[0.07] bg-white/[0.015] p-4 sm:p-5">
                        <div className="flex items-center gap-4 px-1">
                          <span className="grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.03]"><Icon className="h-5 w-5 text-white/75" /></span>
                          <div className="flex-1">
                            <h3 className="font-heading font-semibold text-[24px] leading-tight">{c.label}</h3>
                            <div className="mt-1 flex items-center gap-3"><p className="text-[12px] tracking-[0.12em] text-white/45">{done}/{all.length} packed</p>
                              <span className="h-1 w-28 overflow-hidden rounded-full bg-white/10"><span className="block h-full bg-zest-400" style={{ width: `${(done / all.length) * 100}%` }} /></span></div>
                          </div>
                          <button onClick={() => setClosed((s) => ({ ...s, [c.id]: !s[c.id] }))} aria-label={isClosed ? 'Expand' : 'Collapse'} className="no-print grid h-10 w-10 place-items-center rounded-full text-white/55 hover:text-white"><ChevronDown className={cn('h-4 w-4 transition', !isClosed && 'rotate-180')} /></button>
                          <button onClick={() => markAll(c.id)} aria-label="Mark all packed" title="Mark all packed" className="no-print grid h-10 w-10 place-items-center rounded-full border border-white/10 text-white/55 hover:text-zest-300"><CheckCheck className="h-4 w-4" /></button>
                        </div>
                        {!isClosed && (
                          <div className="mt-4 space-y-2.5">
                            {list.map((i) => <Row key={i.id} i={i} onChange={(p) => setItem(i.id, p)} onDelete={() => delItem(i.id)} />)}
                          </div>
                        )}
                      </section>
                    );
                  })}
                  {!shown.length && <p className="rounded-2xl border border-white/[0.08] p-6 text-center text-[14px] text-white/55">Nothing matches. {filter === 'todo' ? 'Everything is packed!' : ''}</p>}
                </div>

                <div className="no-print mt-10 flex flex-wrap items-center gap-3 rounded-[24px] border border-white/[0.08] bg-white/[0.02] p-5">
                  <Mic className="h-5 w-5 text-zest-300" />
                  <p className="flex-1 text-[14px] font-light text-white/70">Ask Safar on chat or voice: “{trip.dest.split(',')[0]} ke liye kya pack karun?” or “mujhe permit chahiye?”</p>
                  <Link to={`/chat?q=${encodeURIComponent(`Pre-trip checklist for ${trip.dest}${trip.date ? ` from ${trip.date}` : ''}, ${trip.days} days`)}`} className="rounded-full bg-zest-400 px-5 py-2.5 text-[13px] font-medium text-pine-950 hover:bg-zest-300">Ask Safar</Link>
                  <Link to={`/plan-trip?to=${encodeURIComponent(trip.dest)}`} className="rounded-full border border-white/15 px-5 py-2.5 text-[13px] hover:bg-white/[0.05]">Plan this trip</Link>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
      {toast && <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-zest-400 px-5 py-2.5 text-[13px] font-medium text-pine-950 shadow-lift">{toast}</div>}
    </PageShell>
  );
}

const inputCls = 'w-full rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4 text-[16px] text-white outline-none placeholder:text-white/35 focus:border-zest-400/50';
const Field = ({ label, children }) => (
  <div className="mb-5"><p className="mb-2.5 text-[11.5px] font-semibold uppercase tracking-[0.22em] text-white/70">{label}</p>{children}</div>
);
const Tool = ({ icon: Icon, onClick, children }) => (
  <button onClick={onClick} className="flex items-center gap-2 rounded-full border border-white/10 px-4 py-2.5 text-[13.5px] font-medium text-white/85 hover:border-white/25 hover:text-white"><Icon className="h-4 w-4" />{children}</button>
);
const Stat = ({ icon: Icon, label, value, sub, hot }) => (
  <div className={cn('rounded-2xl border p-4', hot ? 'border-zest-400/40 bg-zest-400/[0.05]' : 'border-white/[0.08] bg-white/[0.02]')}>
    <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white/50"><Icon className="h-3.5 w-3.5" />{label}</p>
    <p className={cn('mt-2 text-[26px] font-medium tracking-tight', hot && 'text-zest-300')}>{value}</p>
    <p className="text-[12px] font-light text-white/45">{sub}</p>
  </div>
);
function Ring({ pct }) {
  const r = 62; const c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto h-[156px] w-[156px]">
      <svg viewBox="0 0 156 156" className="h-full w-full -rotate-90">
        <circle cx="78" cy="78" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="9" />
        <circle cx="78" cy="78" r={r} fill="none" stroke="#D7EE4E" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} className="transition-[stroke-dashoffset] duration-700" />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center"><div><p className="text-[36px] font-medium leading-none tracking-tight">{pct}%</p><p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.2em] text-white/50">Packed</p></div></div>
    </div>
  );
}
function Collapsible({ title, sub, children }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="mt-8">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 text-left">
        <span className="text-[11.5px] font-semibold uppercase tracking-[0.26em] text-zest-300">{title}</span>
        <span className="h-px flex-1 border-t border-dashed border-white/15" />
        <ChevronDown className={cn('h-4 w-4 text-white/50 transition', open && 'rotate-180')} />
      </button>
      {sub && <p className="mt-1.5 text-[12px] font-light text-white/45">{sub}</p>}
      {open && <div className="mt-4">{children}</div>}
    </div>
  );
}

function Row({ i, onChange, onDelete }) {
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(i.name);
  const [note, setNote] = useState(i.note || '');
  const pr = PRIORITY[i.pr];
  return (
    <div className={cn('flex items-center gap-4 rounded-[20px] border px-4 py-3.5 transition sm:px-5',
      i.done ? 'border-white/[0.05] bg-white/[0.01] opacity-60' : 'border-white/[0.08] bg-white/[0.025] hover:border-zest-400/40')}>
      <button onClick={() => onChange({ done: !i.done })} aria-label={i.done ? 'Mark not packed' : 'Mark packed'}
        className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl border transition', i.done ? 'border-zest-400 bg-zest-400 text-pine-950' : 'border-white/20 hover:border-zest-400/60')}>
        {i.done && <Check className="h-4 w-4" />}
      </button>
      <div className="min-w-0 flex-1">
        {edit ? (
          <form onSubmit={(e) => { e.preventDefault(); onChange({ name: name.trim() || i.name, note: note.trim() }); setEdit(false); }} className="flex flex-col gap-2 sm:flex-row">
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className="flex-1 rounded-xl border border-white/15 bg-transparent px-3 py-1.5 text-[15px] outline-none focus:border-zest-400/50" />
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note" className="flex-1 rounded-xl border border-white/15 bg-transparent px-3 py-1.5 text-[13px] outline-none focus:border-zest-400/50" />
            <button className="rounded-xl bg-zest-400 px-3 text-[12.5px] font-medium text-pine-950">Save</button>
          </form>
        ) : (
          <>
            <p className={cn('text-[16px]', i.done && 'line-through decoration-white/40')}>{i.name}{i.qty > 1 && <span className="ml-2 text-[12px] text-zest-300">×{i.qty}</span>}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12.5px] text-white/45">
              {i.g > 0 && <span className="tracking-wide">{kg(i.g * i.qty)}</span>}
              {i.vault && <Link to="/vault" className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-zest-300/90 hover:text-zest-300"><FolderLock className="h-3 w-3" />Store in vault</Link>}
              {i.note && <span className="text-white/60">{i.note}</span>}
            </p>
          </>
        )}
      </div>
      <div className="no-print flex shrink-0 items-center gap-1.5">
        <div className="hidden items-center rounded-full border border-white/10 sm:flex">
          <button onClick={() => onChange({ qty: Math.max(1, i.qty - 1) })} disabled={i.qty <= 1} aria-label="Fewer" className="grid h-8 w-8 place-items-center text-white/60 hover:text-white disabled:opacity-30"><Minus className="h-3.5 w-3.5" /></button>
          <span className="w-6 text-center text-[13.5px]">{i.qty}</span>
          <button onClick={() => onChange({ qty: Math.min(99, i.qty + 1) })} aria-label="More" className="grid h-8 w-8 place-items-center text-white/60 hover:text-white"><Plus className="h-3.5 w-3.5" /></button>
        </div>
        <button onClick={() => onChange({ pr: NEXT_PRIORITY[i.pr] })} title={`${pr.label} — click to change`}
          className={cn('rounded-lg border px-2 py-1 text-[10.5px] font-semibold tracking-[0.1em]',
            i.pr === 'critical' ? 'border-zest-400/60 bg-zest-400/10 text-zest-300' : i.pr === 'high' ? 'border-white/20 bg-white/[0.06] text-white/75' : 'border-white/10 text-white/45')}>{pr.short}</button>
        <button onClick={() => setEdit((v) => !v)} aria-label="Edit" className="grid h-8 w-8 place-items-center text-white/50 hover:text-white"><Pencil className="h-3.5 w-3.5" /></button>
        <button onClick={onDelete} aria-label="Delete" className="grid h-8 w-8 place-items-center text-white/50 hover:text-clay-400"><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}

function AddItem({ onAdd, onCancel }) {
  const [f, setF] = useState({ name: '', cat: 'misc', qty: 1, pr: 'normal', g: '', note: '' });
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (f.name.trim()) onAdd({ ...f, name: f.name.trim(), qty: Number(f.qty) || 1, g: Number(f.g) || 0, vault: f.cat === 'documents' }); }}
      className="no-print mt-4 grid gap-3 rounded-[22px] border border-zest-400/25 bg-zest-400/[0.03] p-4 sm:grid-cols-[2fr_1fr_80px_1fr_90px_auto]">
      <input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="What to pack" className={smallInput} />
      <select value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })} className={smallInput}>{CATEGORIES.map((c) => <option key={c.id} value={c.id} className="bg-pine-900">{c.label}</option>)}</select>
      <input type="number" min={1} value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} aria-label="Quantity" className={smallInput} />
      <select value={f.pr} onChange={(e) => setF({ ...f, pr: e.target.value })} className={smallInput}>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k} className="bg-pine-900">{v.label}</option>)}</select>
      <input type="number" min={0} value={f.g} onChange={(e) => setF({ ...f, g: e.target.value })} placeholder="grams" className={smallInput} />
      <div className="flex gap-2"><button className="rounded-xl bg-zest-400 px-4 text-[13px] font-medium text-pine-950">Add</button><button type="button" onClick={onCancel} className="rounded-xl border border-white/15 px-3 text-[13px]">Cancel</button></div>
    </form>
  );
}
const smallInput = 'rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[14px] text-white outline-none focus:border-zest-400/50';
