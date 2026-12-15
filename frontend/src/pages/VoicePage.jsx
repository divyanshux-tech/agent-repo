import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Keyboard, Mic, MicOff, PhoneOff, MessageSquare, Send, X, Orbit, Compass, Search, Sparkles,
  CalendarDays, Languages, Siren, BookOpen, Footprints, Lock, ListChecks, History, LogIn,
} from 'lucide-react';
import { newThreadId } from '../lib/identity';
import { useSmartAuth } from '../components/auth/AuthProvider';
import { LoginGate } from '../components/auth/LoginGate';
import { openDocumentCommand } from '../lib/vault';
import { PLACE_GROUPS, searchPlaces } from '../lib/places';
import DotOrb from '../components/voice/DotOrb';
import Immersive360 from '../components/panorama/Immersive360';
import { ResultCard, expandResult } from '../components/results/ResultCards';
import { downloadItineraryPdf, loadPlan, openPlanPage, savePlan } from '../components/results/ItineraryPlan';
import { registerHandler } from '../lib/viewControl';
import SosSheet from '../components/safety/SosSheet';
import { Logo } from '../components/brand/Logo';
import { LiveVoiceClient } from '../lib/liveVoice';
import { cn } from '../utils/cn';

const STATUS = {
  closed: 'Tap to start talking',
  connecting: 'Connecting',
  listening: 'Listening',
  thinking: 'Looking that up',
  speaking: 'Safar is speaking',
};

const CHIPS = [
  'Trains from Delhi to Jaipur',
  'Meri ek itinerary bnao 5 din ki, 20 hazar budget, Varanasi',
  'Mujhe Kalpa dekhna hai',
  'Hidden gems near Kochi',
  'Hampi ki street pe le chalo',
  'Station se hotel tak cab chahiye',
  'Kerala mein kaunse festivals aur dance forms hain?',
];

const GREETING_CUE =
  '(The user just opened the app and tapped the mic. Greet them warmly in one short Hinglish line and ask where they want to go. Do not mention this note.)';

const ease = [0.22, 1, 0.36, 1];

const LANGS = [
  ['auto', 'Auto'], ['hinglish', 'Hinglish'], ['hi', 'हिन्दी'], ['en', 'English'], ['ta', 'தமிழ்'], ['te', 'తెలుగు'],
  ['bn', 'বাংলা'], ['mr', 'मराठी'], ['gu', 'ગુજરાતી'], ['kn', 'ಕನ್ನಡ'], ['ml', 'മലയാളം'], ['pa', 'ਪੰਜਾਬੀ'],
];
const LOCAL_LANGS = [
  ['ta', 'Tamil'], ['te', 'Telugu'], ['kn', 'Kannada'], ['ml', 'Malayalam'], ['bn', 'Bengali'], ['mr', 'Marathi'],
  ['gu', 'Gujarati'], ['pa', 'Punjabi'], ['or', 'Odia'], ['as', 'Assamese'], ['ur', 'Urdu'], ['kok', 'Konkani'],
  ['ne', 'Nepali'], ['hi', 'Hindi'], ['en', 'English'],
];
const VOICES = [['Aoede', 'Aoede · warm'], ['Kore', 'Kore · bright'], ['Leda', 'Leda · soft'], ['Zephyr', 'Zephyr · calm'],
  ['Puck', 'Puck · upbeat'], ['Charon', 'Charon · deep'], ['Orus', 'Orus · steady']];
const GROUPS = [['solo', 'Solo'], ['couple', 'Couple'], ['friends', 'Friends'], ['family', 'Family']];

// cards a tool result should never put on screen by itself (the stage or a sheet shows it instead)
const NO_CARD = new Set(['SHOW_PANORAMA', 'SHOW_STORY', 'SHOW_SOS', 'EXPORT_PDF', 'SWITCH_VIEW', 'CONTROL_VIEW', 'OPEN_DOCUMENT']);
const MAX_CARDS = 2;

const pill = 'flex items-center gap-1.5 rounded-full border border-white/10 bg-forest-950/55 px-3 py-1.5 text-[12px] text-white/70 backdrop-blur-xl transition-colors hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40';

// Speech recognition sometimes hears Hindi as Korean/Chinese/Japanese; don't put that garbage on screen.
const FOREIGN = /[ᄀ-ᇿ぀-ヿ㄰-㆏㐀-鿿가-힯]/g;
const readable = (t) => {
  const s = (t || '').trim();
  if (!s) return '';
  const foreign = (s.match(FOREIGN) || []).length;
  return foreign / s.replace(/\s/g, '').length > 0.15 ? '' : s;
};

const Picker = ({ value, onChange, options, label, disabled }) => (
  <label className="relative">
    <span className="sr-only">{label}</span>
    <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}
      className="appearance-none rounded-full border border-white/10 bg-forest-950/50 py-1.5 pl-3 pr-7 text-[12px] text-white/75 backdrop-blur-xl transition-colors hover:text-white focus:outline-none disabled:opacity-50 [color-scheme:dark]">
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-white/40">▼</span>
  </label>
);

/* Slide-in list of places, grouped by kind; picking one asks Safar to show it. */
function PlaceBrowser({ open, onClose, onPick }) {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('all');
  const list = searchPlaces(q, group);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="scrim" className="absolute inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside key="panel" initial={{ x: -24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -24, opacity: 0 }} transition={{ duration: 0.35, ease }}
            className="absolute inset-y-0 left-0 z-50 flex w-full max-w-[360px] flex-col border-r border-white/[0.06] bg-forest-900/95 backdrop-blur-xl">
            <div className="flex items-center justify-between px-5 pb-3 pt-5">
              <div>
                <div className="text-[15px] font-medium text-white">Where to?</div>
                <div className="text-[11.5px] text-white/40">Pick a place — Safar opens the view and guides you</div>
              </div>
              <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-white/50 hover:text-white" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="px-5">
              <label className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 focus-within:border-brass-400/40">
                <Search className="h-3.5 w-3.5 text-white/40" />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a place or state"
                  className="min-w-0 flex-1 bg-transparent text-[13px] text-white placeholder:text-white/30 focus:outline-none" />
              </label>
              <div className="-mx-1 mt-3 flex gap-1 overflow-x-auto px-1 pb-2">
                {[{ key: 'all', label: 'All' }, ...PLACE_GROUPS].map((g) => (
                  <button key={g.key} onClick={() => setGroup(g.key)}
                    className={cn('shrink-0 rounded-full px-2.5 py-1 text-[11px] transition-colors',
                      group === g.key ? 'bg-brass-400 text-forest-950' : 'border border-white/[0.08] text-white/55 hover:text-white')}>
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-5">
              {list.map((p) => (
                <button key={`${p.name}-${p.group}`} onClick={() => onPick(p)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.05]">
                  <span className="text-[13px] text-white/85">{p.name}</span>
                  <span className="text-[11px] text-white/35">{p.state}</span>
                </button>
              ))}
              {list.length === 0 && q.trim() && (
                <button onClick={() => onPick({ name: q.trim(), state: 'India' })}
                  className="w-full rounded-lg px-2.5 py-2 text-left text-[13px] text-brass-300 hover:bg-white/[0.05]">
                  Show “{q.trim()}” anyway →
                </button>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

/* Quick trip form: fills the details Safar needs, then asks her in one sentence. */
function PlanForm({ open, onClose, onSubmit, defaultPlace }) {
  const inAWeek = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const [f, setF] = useState({ place: '', days: 3, budget: 20000, group: 'solo', people: 1, from: 'Delhi', start: inAWeek });
  useEffect(() => { if (open && defaultPlace) setF((x) => (x.place ? x : { ...x, place: defaultPlace })); }, [open, defaultPlace]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = (e) => {
    e.preventDefault();
    if (!f.place.trim()) return;
    const people = f.group === 'solo' ? 1 : Math.max(2, Number(f.people) || 2);
    onSubmit(`Meri ${f.place.trim()} ki ${f.days} din ki itinerary bnao, ${f.from} se, ${f.group} trip, ${people} log, `
      + `total budget ${f.budget} rupaye, ${f.start} se shuru.`);
  };
  const field = 'w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-[13px] text-white placeholder:text-white/30 focus:border-brass-400/40 focus:outline-none [color-scheme:dark]';
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="s" className="absolute inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.form key="f" onSubmit={submit} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.3, ease }}
            className="absolute left-1/2 top-1/2 z-50 w-[min(440px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/[0.08] bg-forest-900/95 p-5 backdrop-blur-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="text-[15px] font-medium text-white">Plan a trip</div>
                <div className="text-[11.5px] text-white/40">Safar builds it day by day — then download the PDF</div>
              </div>
              <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-white/50 hover:text-white" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-[11px] text-white/45">
              <label className="col-span-2">Where<input autoFocus value={f.place} onChange={set('place')} placeholder="Varanasi" className={cn(field, 'mt-1')} /></label>
              <label>From<input value={f.from} onChange={set('from')} className={cn(field, 'mt-1')} /></label>
              <label>Start date<input type="date" value={f.start} onChange={set('start')} className={cn(field, 'mt-1')} /></label>
              <label>Days<input type="number" min="1" max="15" value={f.days} onChange={set('days')} className={cn(field, 'mt-1')} /></label>
              <label>Total budget (₹)<input type="number" min="1000" step="1000" value={f.budget} onChange={set('budget')} className={cn(field, 'mt-1')} /></label>
              <div className="col-span-2">
                Who's going
                <div className="mt-1 flex gap-1.5">
                  {GROUPS.map(([v, l]) => (
                    <button key={v} type="button" onClick={() => setF((x) => ({ ...x, group: v, people: v === 'solo' ? 1 : v === 'couple' ? 2 : Math.max(3, x.people) }))}
                      className={cn('flex-1 rounded-full py-1.5 text-[12px]', f.group === v ? 'bg-brass-400 text-forest-950' : 'border border-white/[0.08] text-white/60 hover:text-white')}>{l}</button>
                  ))}
                </div>
              </div>
              {f.group !== 'solo' && (
                <label>People<input type="number" min="2" max="20" value={f.people} onChange={set('people')} className={cn(field, 'mt-1')} /></label>
              )}
            </div>
            <button type="submit" disabled={!f.place.trim()} className="mt-5 w-full rounded-full bg-brass-400 py-2.5 text-[13px] font-medium text-forest-950 disabled:opacity-40">Make my itinerary</button>
          </motion.form>
        </>
      )}
    </AnimatePresence>
  );
}

export default function VoicePage() {
  const [params] = useSearchParams();
  const [state, setState] = useState('closed');
  const [userLine, setUserLine] = useState('');
  const [agentLine, setAgentLine] = useState('');
  const [error, setError] = useState('');
  const [scene, setScene] = useState(null);
  const [sceneCredit, setSceneCredit] = useState([]);
  const [cards, setCards] = useState([]);
  const [step, setStep] = useState(null);
  const [muted, setMuted] = useState(false);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const [lang, setLang] = useState(() => localStorage.getItem('nura.lang') || 'auto');
  const [voice, setVoice] = useState(() => localStorage.getItem('nura.voice') || 'Aoede');
  const [interpret, setInterpret] = useState('');
  const [vantage, setVantage] = useState(null);
  const [browse, setBrowse] = useState(false);
  const [planForm, setPlanForm] = useState(false);
  const [plan, setPlan] = useState(loadPlan);
  const [story, setStory] = useState(null);
  const [storyOpen, setStoryOpen] = useState(false);
  const [sos, setSos] = useState(false);
  const [sosReason, setSosReason] = useState('');
  const [interpOpen, setInterpOpen] = useState(false);
  const [gate, setGate] = useState(null);      // free voice tries used up: { message }
  const [freeLeft, setFreeLeft] = useState(null); // guests: sessions left after this one
  const { configured, signedIn, user } = useSmartAuth();

  useEffect(() => { localStorage.setItem('nura.lang', lang); }, [lang]);
  useEffect(() => { localStorage.setItem('nura.voice', voice); }, [voice]);
  // Safar can press Download PDF for the latest plan
  useEffect(() => (plan ? registerHandler('export_itinerary_pdf', () => downloadItineraryPdf(plan)) : undefined), [plan]);

  const clientRef = useRef(null);
  const levelRef = useRef({ input: 0, output: 0 });
  const lastRole = useRef(null);
  const pendingText = useRef(null);
  const freshTurn = useRef(true); // the first result of a new question replaces the cards
  const lastLook = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const level = useCallback(() => {
    const l = levelRef.current;
    return stateRef.current === 'speaking' ? l.output : l.input;
  }, []);

  const showResult = useCallback((r) => {
    if (r.ui_event === 'SHOW_SOS') { setSosReason(r.data?.reason || ''); setSos(true); return; }
    if (r.data?.scene) {
      setScene(r.data.scene);
      setSceneCredit(r.data.scene.attribution ? [r.data.scene.attribution] : r.attribution || []);
      setStory(r.data.scene.story ? { name: r.data.scene.name, story: r.data.scene.story } : null);
      setStoryOpen(false);
    }
    if (r.ui_event === 'SHOW_ITINERARY' && r.data?.days?.length) {
      // the plan opens on its own page; here only a small card with Review / Download
      savePlan(r.data);
      setPlan(r.data);
    }
    // explore_place / show_panorama / walks / tours: the stage is the answer, no extra cards
    if (['explore_place', 'show_panorama', 'street_view', 'walk_to', 'guided_tour'].includes(r.tool)) return;
    const fresh = expandResult(r).filter((x) => !NO_CARD.has(x.ui_event));
    if (!fresh.length) return;
    const stamp = Date.now();
    const keyed = fresh.map((x, i) => ({ ...x, key: `${x.ui_event}-${stamp}-${i}` }));
    const replace = freshTurn.current;
    freshTurn.current = false;
    setCards((c) => [...keyed, ...(replace ? [] : c)].slice(0, MAX_CARDS));
  }, []);

  // "meri ticket dikhao": open it from the on-device vault; the card is a fallback link if the pop-up is blocked
  useEffect(() => registerHandler('open_document', (_tool, args) => openDocumentCommand(args, (url, name) => {
    freshTurn.current = false;
    setCards((c) => [{ ui_event: 'SHOW_DOC_LINK', data: { url, name }, key: `doc-${Date.now()}` }, ...c].slice(0, MAX_CARDS));
  })), []);

  const start = useCallback(async (firstText, opts = {}) => {
    if (clientRef.current && stateRef.current !== 'closed') return;
    setError('');
    pendingText.current = firstText || null;
    const interpretTo = opts.interpret ?? interpret;
    const client = new LiveVoiceClient({
      onState: (s) => {
        setState(s);
        if (s === 'listening' && clientRef.current && !clientRef.current.greeted) {
          clientRef.current.greeted = true;
          const text = pendingText.current;
          pendingText.current = null;
          if (text) {
            lastRole.current = 'user';
            freshTurn.current = true;
            setUserLine(text);
            clientRef.current.sendText(text);
          } else if (!interpretTo) {
            clientRef.current.sendText(GREETING_CUE, { cue: true });
          }
        }
      },
      onSession: (s) => setFreeLeft(s.signed_in ? null : s.free?.voice ?? null),
      onLoginRequired: (message) => { pendingText.current = null; setGate({ message }); },
      onReady: () => { if (lastLook.current) clientRef.current?.sendViewContext(lastLook.current); },
      onUserText: (t) => {
        if (lastRole.current !== 'user') { setUserLine(''); freshTurn.current = true; }
        lastRole.current = 'user';
        setUserLine((u) => (u + t).slice(-220));
      },
      onAgentText: (t) => {
        if (lastRole.current !== 'agent') setAgentLine('');
        lastRole.current = 'agent';
        setAgentLine((a) => (a + t).slice(-600));
      },
      onToolStep: (s) => setStep(s.status === 'running' ? s.message : null),
      onToolResult: showResult,
      onError: (m) => setError(m),
      onLevel: (l) => { levelRef.current = l; },
    }, { lang, voice, interpret: interpretTo || undefined, thread: newThreadId() }); // each call is its own history entry
    clientRef.current = client;
    await client.start();
  }, [lang, voice, interpret, showResult]);

  const stop = useCallback(() => {
    clientRef.current?.stop();
    clientRef.current = null;
    setStep(null);
  }, []);

  useEffect(() => {
    const place = params.get('place');
    const q = params.get('q');
    if (place) setDraft(`Show me ${place} in 360 and guide me`);
    else if (q) setDraft(q.slice(0, 300));
    return () => clientRef.current?.stop();
  }, [params]);

  const active = state !== 'closed';
  const immersive = !!scene;
  // the orb owns the middle only on the welcome screen; otherwise it waits in the corner
  const corner = active || immersive || cards.length > 0;

  const onOrb = () => (active ? stop() : start());
  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    clientRef.current?.setMuted(next);
  };
  const say = (text) => {
    freshTurn.current = true;
    if (!active) { start(text); return; }
    lastRole.current = 'user';
    setUserLine(text);
    clientRef.current?.sendText(text);
  };
  const sendTyped = (e) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    say(text);
  };
  const pickPlace = (p) => {
    setBrowse(false);
    say(`Mujhe ${p.name}, ${p.state} dikhao`);
  };
  const askGems = () => say(scene ? `${scene.name} ke paas ke hidden gems batao` : 'Mere liye kuch hidden gems batao — pehle poochho kahan');
  const startInterpreter = (code) => {
    setInterpOpen(false);
    setInterpret(code);
    stop();
    if (code) setTimeout(() => start(null, { interpret: code }), 250);
  };
  const onLook = useCallback((view) => {
    lastLook.current = view;
    clientRef.current?.sendViewContext(view);
  }, []);

  const kind = vantage?.kind || scene?.kind;
  const credit = vantage?.attribution || sceneCredit[0];
  const street = !!vantage?.mapillary_id;
  const interpName = LOCAL_LANGS.find(([c]) => c === interpret)?.[1];

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-forest-950 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,rgba(215,238,78,0.06),transparent_60%)]" />

      {/* the stage: 360° / street view, full bleed */}
      <AnimatePresence>
        {immersive && (
          <motion.div key="stage" className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.1, ease }}>
            <Immersive360 scene={scene} onLook={onLook} autoTour={false}
              onVantage={(v, i, n) => setVantage({ ...v, position: n > 1 ? `${i + 1} / ${n}` : null })} />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-forest-950/70 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-forest-950/80 to-transparent" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* top bar */}
      <header className="absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <Link to="/" aria-label="Home" className="shrink-0"><Logo dark size={26} /></Link>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
          <button onClick={() => setBrowse(true)} className={pill}><Compass className="h-3.5 w-3.5" /> Places</button>
          <button onClick={askGems} className={pill}><Sparkles className="h-3.5 w-3.5" /> Hidden gems</button>
          <button onClick={() => (plan ? openPlanPage(plan) : setPlanForm(true))} className={pill}>
            <CalendarDays className="h-3.5 w-3.5" /> {plan ? 'My plan' : 'Plan trip'}
          </button>
          <div className="relative">
            <button onClick={() => setInterpOpen((o) => !o)} className={cn(pill, interpret && 'border-brass-400/40 text-brass-200')}>
              <Languages className="h-3.5 w-3.5" /> {interpret ? `Interpreter · ${interpName}` : 'Interpreter'}
            </button>
            {interpOpen && (
              <div className="absolute right-0 top-full z-40 mt-1.5 w-60 rounded-2xl border border-white/[0.08] bg-forest-900/95 p-2 backdrop-blur-xl">
                <p className="px-2 pb-2 pt-1 text-[11.5px] leading-snug text-white/50">Talking to a local? Pick their language — Safar translates both ways, out loud.</p>
                <div className="grid max-h-60 grid-cols-2 gap-1 overflow-y-auto">
                  {LOCAL_LANGS.map(([c, l]) => (
                    <button key={c} onClick={() => startInterpreter(c)}
                      className={cn('rounded-lg px-2 py-1.5 text-left text-[12px]', interpret === c ? 'bg-brass-400/15 text-brass-200' : 'text-white/70 hover:bg-white/[0.05]')}>{l}</button>
                  ))}
                </div>
                {interpret && <button onClick={() => startInterpreter('')} className="mt-1 w-full rounded-lg px-2 py-1.5 text-left text-[12px] text-rani-400 hover:bg-white/[0.05]">Turn interpreter off</button>}
              </div>
            )}
          </div>
          <button onClick={() => say(scene ? `${scene.name} trip ke liye checklist bana do` : 'Meri trip ke liye pre-trip checklist bana do — pehle poochho kahan')} className={pill}>
            <ListChecks className="h-3.5 w-3.5" /> Checklist
          </button>
          <a href="/vault" target="_blank" rel="noreferrer" className={pill}><Lock className="h-3.5 w-3.5" /> Vault</a>
          <Picker label="Language" value={lang} onChange={setLang} options={LANGS} disabled={active} />
          <Picker label="Voice" value={voice} onChange={setVoice} options={VOICES} disabled={active} />
          <button onClick={() => { setSosReason(''); setSos(true); }} className="flex items-center gap-1.5 rounded-full border border-rani-400/30 bg-rani-500/15 px-3 py-1.5 text-[12px] font-medium text-rani-400 backdrop-blur-xl hover:bg-rani-500/25">
            <Siren className="h-3.5 w-3.5" /> SOS
          </button>
          <Link to="/chat" className={pill}><MessageSquare className="h-3.5 w-3.5" /> Chat</Link>
          <Link to="/chat?history=1" className={pill} title="Your saved chat and voice sessions"><History className="h-3.5 w-3.5" /> History</Link>
          {configured && (signedIn ? (
            <span className={cn(pill, 'max-w-[160px] cursor-default')} title={user?.email}>
              {user?.imageUrl
                ? <img src={user.imageUrl} alt="" className="h-4 w-4 rounded-full object-cover" />
                : <span className="grid h-4 w-4 place-items-center rounded-full bg-brass-400 text-[9px] font-semibold text-forest-950">{(user?.firstName || '?')[0].toUpperCase()}</span>}
              <span className="truncate">{user?.firstName}</span>
            </span>
          ) : (
            <Link to="/auth?mode=login&next=%2Fvoice" className={cn(pill, 'border-brass-400/30 text-brass-200')}>
              <LogIn className="h-3.5 w-3.5" /> Log in{freeLeft != null && ` · ${freeLeft} free left`}
            </Link>
          ))}
        </div>
      </header>
      <LoginGate open={!!gate} kind="voice" message={gate?.message} onClose={() => setGate(null)} />

      <PlaceBrowser open={browse} onClose={() => setBrowse(false)} onPick={pickPlace} />
      <PlanForm open={planForm} onClose={() => setPlanForm(false)} defaultPlace={scene?.name}
        onSubmit={(text) => { setPlanForm(false); say(text); }} />

      {/* where you are: one compact line, top-left under the header */}
      <AnimatePresence>
        {immersive && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.5, ease, delay: 0.3 }}
            className="absolute left-4 top-[60px] z-20 flex max-w-[min(560px,70vw)] flex-wrap items-center gap-x-2 gap-y-1 sm:left-6">
            <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-brass-300/90">
              {street ? <Footprints className="h-3 w-3" /> : <Orbit className="h-3 w-3" />}
              {street ? 'Street level' : kind === '360' ? '360°' : kind === 'panorama' ? 'Panorama' : 'Photo'}
            </span>
            <span className="caption-shadow max-w-[420px] truncate text-[16px] font-medium text-white" title={scene.name}>{scene.name}</span>
            {[scene.city, scene.state].filter(Boolean).length > 0 && (
              <span className="caption-shadow max-w-[220px] truncate text-[12px] text-white/65">
                {[...new Set([scene.city, scene.state].filter(Boolean).map((x) => x.split(',')[0].trim()))].join(', ')}
              </span>
            )}
            {story && (
              <button onClick={() => setStoryOpen((o) => !o)} className="flex items-center gap-1 rounded-full border border-white/10 bg-forest-950/55 px-2.5 py-1 text-[11px] text-white/70 backdrop-blur-xl hover:text-white">
                <BookOpen className="h-3 w-3" /> {storyOpen ? 'Hide' : 'About this place'}
              </button>
            )}
            <button onClick={() => { setScene(null); setVantage(null); setStory(null); lastLook.current = null; }}
              className="flex items-center gap-1 rounded-full border border-white/10 bg-forest-950/55 px-2.5 py-1 text-[11px] text-white/60 backdrop-blur-xl hover:text-white">
              <X className="h-3 w-3" /> Leave
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      {immersive && credit && <div className="absolute bottom-2 left-1/2 z-10 -translate-x-1/2 text-[9.5px] text-white/30">{credit}</div>}

      {/* one column of cards, only what was just asked for */}
      <div className="absolute right-4 top-[60px] z-20 w-[min(380px,calc(100vw-2rem))] space-y-3 sm:right-6">
        <AnimatePresence initial={false}>
          {storyOpen && story && (
            <motion.div key="story" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} transition={{ duration: 0.4, ease }}
              className="max-h-[52vh] overflow-y-auto rounded-2xl">
              <ResultCard result={{ ui_event: 'SHOW_STORY', data: story }} />
            </motion.div>
          )}
          {!storyOpen && cards.map((c) => (
            <motion.div key={c.key} layout initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} transition={{ duration: 0.4, ease }} className="relative">
              <button onClick={() => setCards((cs) => cs.filter((x) => x.key !== c.key))} className="absolute right-2 top-2.5 z-10 grid h-6 w-6 place-items-center rounded-full text-white/40 hover:bg-white/10 hover:text-white" aria-label="Dismiss">
                <X className="h-3.5 w-3.5" />
              </button>
              <div className={cn('overflow-y-auto rounded-2xl', cards.length > 1 ? 'max-h-[calc((100dvh-22rem)/2)]' : 'max-h-[calc(100dvh-22rem)]')}>
                <ResultCard result={c} onOpenPanorama={setScene} />
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* welcome: the orb in the middle */}
      <AnimatePresence>
        {!corner && (
          <motion.main key="welcome" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.5, ease }}
            className="relative z-10 mx-auto flex h-full max-w-3xl flex-col items-center justify-center px-6 pb-10">
            <DotOrb state="idle" level={level} size={260} onClick={onOrb} label="Start voice session" />
            <div className="mt-4 text-[10.5px] font-medium uppercase tracking-[0.28em] text-brass-400">{STATUS.closed}</div>
            <p className="mt-5 max-w-2xl text-center font-heading font-semibold text-[24px] leading-snug text-white/80 sm:text-[28px]">
              Main Safar hoon. Ask me anything about India.
            </p>
            {error && <p className="mt-3 text-[12px] text-rani-400">{error}</p>}
            <form onSubmit={sendTyped} className="mt-6 flex w-full max-w-md items-center gap-2 rounded-full border border-white/10 bg-forest-900/70 py-1 pl-4 pr-1 backdrop-blur-xl focus-within:border-brass-400/40">
              <Keyboard className="h-3.5 w-3.5 shrink-0 text-white/30" />
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Or type to start"
                className="min-w-0 flex-1 bg-transparent py-1.5 text-[13px] text-white placeholder:text-white/30 focus:outline-none" />
              <button type="submit" disabled={!draft.trim()} className="grid h-8 w-8 place-items-center rounded-full bg-brass-400 text-forest-950 disabled:opacity-30" aria-label="Send"><Send className="h-3.5 w-3.5" /></button>
            </form>
            <div className="mt-7 flex flex-wrap justify-center gap-2">
              {CHIPS.map((c) => (
                <button key={c} onClick={() => say(c)}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-[12.5px] text-white/70 transition-colors hover:border-brass-400/30 hover:text-white">{c}</button>
              ))}
            </div>
          </motion.main>
        )}
      </AnimatePresence>

      {/* talking: orb bottom-right, a small caption right under it */}
      {corner && (
        <div className="absolute bottom-4 right-4 z-30 flex w-[min(320px,calc(100vw-2rem))] flex-col items-end sm:right-6">
          <div className="flex items-end gap-2">
            <div className="flex flex-col items-end gap-1.5 pb-2">
              <div className={cn('rounded-full bg-forest-950/60 px-2.5 py-1 text-[9.5px] font-medium uppercase tracking-[0.22em] backdrop-blur-xl',
                state === 'listening' ? 'text-peacock-300' : 'text-brass-400')}>
                {interpret && active ? `Interpreting · ${interpName}` : step || STATUS[state]}
              </div>
              <div className="flex items-center gap-1.5">
                {active && (
                  <button onClick={toggleMute} className={cn('grid h-9 w-9 place-items-center rounded-full border backdrop-blur-xl', muted ? 'border-rani-400/40 bg-rani-500/15 text-rani-400' : 'border-white/10 bg-forest-950/55 text-white/65 hover:text-white')} aria-label={muted ? 'Unmute' : 'Mute'}>
                    {muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  </button>
                )}
                {active && (
                  <button onClick={() => setTyping((t) => !t)} className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-forest-950/55 text-white/65 backdrop-blur-xl hover:text-white" aria-label="Type a message">
                    <Keyboard className="h-3.5 w-3.5" />
                  </button>
                )}
                {active && (
                  <button onClick={stop} className="grid h-9 w-9 place-items-center rounded-full border border-rani-400/30 bg-rani-500/15 text-rani-400 backdrop-blur-xl hover:bg-rani-500/25" aria-label="End call">
                    <PhoneOff className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
            <DotOrb state={state === 'closed' ? 'idle' : state} level={level} size={84} onClick={onOrb}
              label={active ? 'End voice session' : 'Start voice session'} />
          </div>

          {(agentLine || readable(userLine) || error) && (
            <div className="caption-shadow mt-1.5 w-full text-right">
              {readable(userLine) && <p className="line-clamp-1 text-[11.5px] italic text-white/55">“{userLine.trim()}”</p>}
              {agentLine && (
                <p className="mt-0.5 line-clamp-4 text-[13px] font-light leading-[1.45] text-white/90">{agentLine.trim()}</p>
              )}
              {error && <p className="mt-0.5 text-[11.5px] text-rani-400">{error}</p>}
            </div>
          )}

          {(typing || !active) && (
            <form onSubmit={sendTyped} className="mt-2 flex w-full items-center gap-2 rounded-full border border-white/10 bg-forest-900/75 py-0.5 pl-3.5 pr-1 backdrop-blur-xl focus-within:border-brass-400/40">
              <Keyboard className="h-3.5 w-3.5 shrink-0 text-white/30" />
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={active ? 'Type instead' : 'Type, or tap the orb'}
                className="min-w-0 flex-1 bg-transparent py-1.5 text-[12.5px] text-white placeholder:text-white/30 focus:outline-none" />
              <button type="submit" disabled={!draft.trim()} className="grid h-7 w-7 place-items-center rounded-full bg-brass-400 text-forest-950 disabled:opacity-30" aria-label="Send"><Send className="h-3 w-3" /></button>
            </form>
          )}
        </div>
      )}

      <SosSheet open={sos} onClose={() => setSos(false)} reason={sosReason} />
    </div>
  );
}
