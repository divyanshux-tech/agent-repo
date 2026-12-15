import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  MessageSquarePlus, ArrowLeft, Mic, Send, Square, Check, Loader2, AlertCircle, History, Menu, X,
  Compass, Plane, BedDouble, Sparkles, Lock, Trash2, LogIn, LogOut, MessageSquare,
} from 'lucide-react';
import { Logo } from '../components/brand/Logo';
import { ResultCard, expandResult } from '../components/results/ResultCards';
import { PANELS, ToolPanel } from '../components/chat/ToolPanels';
import Immersive360 from '../components/panorama/Immersive360';
import { deleteThread, getThread, listThreads, streamChat } from '../lib/api';
import { LoginRequiredError, newThreadId } from '../lib/identity';
import { useSmartAuth } from '../components/auth/AuthProvider';
import { LoginGate } from '../components/auth/LoginGate';
import { commandView, registerHandler } from '../lib/viewControl';
import SosSheet from '../components/safety/SosSheet';
import { downloadItineraryPdf, loadPlan, savePlan } from '../components/results/ItineraryPlan';
import { openDocumentCommand } from '../lib/vault';
import { cn } from '../utils/cn';

const STORE_KEY = 'nura.chat.v2';
const THREAD_KEY = 'nura.chat.thread';
const MAX_SENT = 40; // turns of context sent with each question
const ease = [0.22, 1, 0.36, 1];

const storedThread = () => {
  try {
    const t = sessionStorage.getItem(THREAD_KEY);
    if (t && /^[0-9a-f-]{36}$/i.test(t)) return t;
  } catch { /* private mode */ }
  return newThreadId();
};

const when = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 864e5);
  if (days < 1) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (days < 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

const SUGGESTIONS = [
  { tag: 'Plan', icon: Compass, text: 'Plan 5 days in Kerala under ₹30k' },
  { tag: 'Find flights', icon: Plane, text: 'Flights Delhi to Leh next month' },
  { tag: 'Find stays', icon: BedDouble, text: 'Homestays in Munnar for 4 friends' },
  { tag: 'Discover', icon: Sparkles, text: 'Hidden gems near Udaipur?' },
];

const FEATURES = ['Day-by-day itineraries', 'Fares in ₹', 'Cab links station → hotel', 'Bus routes on a map',
  'Festivals & local food', 'Pre-trip checklist', 'Train delay alerts', 'Document vault', 'Live 360° views', 'Safety & SOS'];

/* ── tiny markdown: **bold**, lists, paragraphs ───────────────────────────── */
function Inline({ text }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => (p.startsWith('**') && p.endsWith('**')
    ? <strong key={i} className="font-medium text-white">{p.slice(2, -2)}</strong>
    : <React.Fragment key={i}>{p.replace(/(^|\s)\*([^*]+)\*/g, '$1$2')}</React.Fragment>));
}

function Markdown({ text }) {
  const blocks = text.split(/\n{2,}/);
  return blocks.map((block, bi) => {
    const lines = block.split('\n').filter(Boolean);
    const isList = lines.length && lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l));
    if (isList) {
      return (
        <ul key={bi} className="my-2 space-y-1.5">
          {lines.map((l, i) => (
            <li key={i} className="flex gap-2.5"><span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-brass-400" /><span><Inline text={l.replace(/^\s*([-*•]|\d+\.)\s+/, '')} /></span></li>
          ))}
        </ul>
      );
    }
    return <p key={bi} className="my-2 first:mt-0 last:mb-0">{lines.map((l, i) => <React.Fragment key={i}>{i > 0 && <br />}<Inline text={l.replace(/^#+\s*/, '')} /></React.Fragment>)}</p>;
  });
}

/* reveal new agent text at a human pace */
function useReveal(text, active) {
  const [n, setN] = useState(active ? 0 : text.length);
  useEffect(() => {
    if (!active) { setN(text.length); return undefined; }
    let raf;
    let last = performance.now();
    const step = (now) => {
      const dt = now - last;
      last = now;
      setN((c) => {
        const next = Math.min(text.length, c + Math.max(1, Math.round(dt * 0.09)));
        if (next < text.length) raf = requestAnimationFrame(step);
        return next;
      });
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, active]);
  return text.slice(0, n);
}

function AgentText({ text, animate }) {
  const shown = useReveal(text, animate);
  return <div className="text-[14.5px] leading-[1.7] text-white/80"><Markdown text={shown} /></div>;
}

function Steps({ steps }) {
  if (!steps?.length) return null;
  return (
    <div className="mb-2 flex flex-wrap gap-1.5">
      {steps.map((s) => (
        <span key={s.tool} className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]',
          s.status === 'running' && 'border-brass-400/25 text-brass-300',
          s.status === 'done' && 'border-white/[0.07] text-white/45',
          s.status === 'error' && 'border-rani-400/25 text-rani-400')}>
          {s.status === 'running' && <Loader2 className="h-3 w-3 animate-spin" />}
          {s.status === 'done' && <Check className="h-3 w-3" />}
          {s.status === 'error' && <AlertCircle className="h-3 w-3" />}
          {s.message}
        </span>
      ))}
    </div>
  );
}

function Message({ m, isLast, onOpenPanorama, onOpenItinerary }) {
  if (m.role === 'user') {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease }} className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-md bg-white/[0.07] px-4 py-2.5 text-[14px] leading-relaxed text-white/90">{m.content}</div>
      </motion.div>
    );
  }
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease }} className="flex gap-3">
      <div className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-brass-400/25 bg-brass-400/10">
        <span className={cn('h-2 w-2 rounded-full bg-brass-400', m.pending && 'animate-pulse')} />
      </div>
      <div className="min-w-0 flex-1">
        <Steps steps={m.steps} />
        {m.content && <AgentText text={m.content} animate={isLast && m.fresh} />}
        {m.pending && !m.content && !m.steps?.length && (
          <div className="flex h-7 items-center gap-1">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/30" style={{ animationDelay: `${i * 120}ms` }} />)}</div>
        )}
        {m.results?.length > 0 && (
          <div className="mt-3 grid gap-3 xl:grid-cols-2">
            {m.results.map((r, i) => (
              <div key={i} className={cn(['SHOW_ITINERARY', 'SHOW_GUIDE', 'SHOW_HOTELS', 'SHOW_CITY_GRAPH', 'SHOW_DISCOVER', 'SHOW_MAP', 'SHOW_BUS_ROUTES', 'SHOW_CULTURE', 'SHOW_CHECKLIST', 'SHOW_SCHEDULE', 'SHOW_STATION_BOARD'].includes(r.ui_event) && 'xl:col-span-2')}>
                <ResultCard result={r} onOpenPanorama={onOpenPanorama} onOpenItinerary={onOpenItinerary} />
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default function ChatPage() {
  const navigate = useNavigate();
  const [messages, setMessages] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(STORE_KEY)) || []; } catch { return []; }
  });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const [pano, setPano] = useState(null);
  const [sos, setSos] = useState(false);
  const [sosReason, setSosReason] = useState('');
  const [plan, setPlan] = useState(loadPlan);
  const [threadId, setThreadId] = useState(storedThread);
  const [threads, setThreads] = useState([]);
  const [account, setAccount] = useState({ signedIn: false, free: null, limits: null });
  const [gate, setGate] = useState(null);
  const [opening, setOpening] = useState(null);
  const { configured, signedIn, user, signOut } = useSmartAuth();
  // the agent can press Download PDF for the latest plan
  useEffect(() => (plan ? registerHandler('export_itinerary_pdf', () => downloadItineraryPdf(plan)) : undefined), [plan]);
  const abortRef = useRef(null);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const clean = messages.filter((m) => !m.pending).map(({ fresh, ...m }) => m); // eslint-disable-line no-unused-vars
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(clean.slice(-40))); } catch { /* too big / private mode */ }
  }, [messages]);

  useEffect(() => { try { sessionStorage.setItem(THREAD_KEY, threadId); } catch { /* private mode */ } }, [threadId]);

  // saved chats and voice sessions of whoever is here (account, or this device as a guest)
  const refreshThreads = useCallback(() => {
    listThreads()
      .then((r) => {
        setThreads(r.threads || []);
        setAccount({ signedIn: r.signed_in, free: r.free, limits: r.limits });
      })
      .catch(() => { /* backend down: the list just stays as it was */ });
  }, []);
  // again after sign-in / sign-out (a short wait lets the guest chats move into the account first)
  useEffect(() => {
    const t = setTimeout(refreshThreads, signedIn ? 900 : 0);
    return () => clearTimeout(t);
  }, [signedIn, refreshThreads]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const patchLast = (fn) => setMessages((ms) => {
    const copy = [...ms];
    copy[copy.length - 1] = fn({ ...copy[copy.length - 1] });
    return copy;
  });

  const send = useCallback(async (text) => {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    setInput('');
    setDrawer(false);
    if (window.innerWidth < 1280) setPanel(null);
    const history = [...messages.filter((m) => m.content && !m.error), { role: 'user', content }]
      .map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }))
      .slice(-MAX_SENT);
    setMessages((ms) => [...ms, { role: 'user', content }, { role: 'assistant', content: '', steps: [], results: [], pending: true, fresh: true }]);
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let gated = false;
    try {
      await streamChat(history, (e) => {
        if (e.type === 'thread') {
          setAccount((a) => ({ ...a, signedIn: e.signed_in, free: e.free }));
        } else if (e.type === 'tool_step') {
          patchLast((m) => {
            const steps = [...(m.steps || [])];
            const i = steps.findIndex((s) => s.tool === e.tool);
            if (i >= 0) steps[i] = e; else steps.push(e);
            return { ...m, steps };
          });
        } else if (e.type === 'tool_result') {
          if (e.ui_event === 'SHOW_SOS') {
            setSosReason(e.data?.reason || '');
            setSos(true);
            return;
          }
          if (e.ui_event === 'EXPORT_PDF') {
            commandView('export_itinerary_pdf', {});
            return;
          }
          if (e.ui_event === 'OPEN_DOCUMENT') {
            openDocumentCommand(e.data || {}, (url, name) => patchLast((m) => ({
              ...m, results: [...(m.results || []), { ui_event: 'SHOW_DOC_LINK', data: { url, name } }],
            })));
            return;
          }
          if (e.ui_event === 'CONTROL_VIEW' || e.ui_event === 'SWITCH_VIEW') {
            // only meaningful when a view is open; the overlay answers through viewControl
            commandView(e.ui_event === 'SWITCH_VIEW' ? 'switch_view' : 'control_view', e.data || {});
            return;
          }
          if (e.ui_event === 'SHOW_ITINERARY' && e.data?.days?.length) {
            savePlan(e.data);
            setPlan(e.data);
          }
          patchLast((m) => ({ ...m, results: [...(m.results || []), ...expandResult(e)] }));
        } else if (e.type === 'message' || e.type === 'error') {
          patchLast((m) => ({ ...m, content: e.content, error: e.type === 'error' }));
        }
      }, ctrl.signal, threadId);
    } catch (err) {
      if (err instanceof LoginRequiredError) {
        // free chats used up: take the question back out and ask them to log in
        gated = true;
        setMessages((ms) => ms.slice(0, -2));
        setInput(content);
        setGate({ message: err.message });
      } else if (err.name !== 'AbortError') {
        patchLast((m) => ({ ...m, content: "I couldn't reach the server just now. Is the backend running?", error: true }));
      }
    } finally {
      if (!gated) patchLast((m) => ({ ...m, pending: false, content: m.content || (ctrl.signal.aborted ? 'Stopped.' : m.content) }));
      setBusy(false);
      abortRef.current = null;
      refreshThreads();
    }
  }, [input, busy, messages, threadId, refreshThreads]);

  // A question typed on the homepage arrives as /chat?q=… — ask it once.
  const [params, setParams] = useSearchParams();
  const asked = useRef(false);
  useEffect(() => {
    // /chat?history=1 (from the voice page): open the history list on small screens
    if (params.get('history')) {
      setParams({}, { replace: true });
      if (window.innerWidth < 1024) setDrawer(true);
      return;
    }
    const q = params.get('q');
    if (!q || asked.current) return;
    asked.current = true;
    setParams({}, { replace: true });
    send(q);
  }, [params, setParams, send]);

  const stop = () => abortRef.current?.abort();
  const reset = () => {
    stop(); setMessages([]); setPanel(null); setDrawer(false);
    setThreadId(newThreadId());
    inputRef.current?.focus();
  };
  const openVoice = (place) => navigate(place ? `/voice?place=${encodeURIComponent(place)}` : '/voice');
  const prompts = messages.filter((m) => m.role === 'user');

  // reopen a saved conversation; a voice session opens as a transcript, and a new question starts a chat
  const openThread = async (t) => {
    if (busy || opening) return;
    setOpening(t.id);
    try {
      const { thread, messages: saved } = await getThread(t.id);
      setMessages(saved.map((m) => ({
        role: m.role,
        content: m.content || '',
        results: (m.results || []).filter((r) => r?.ui_event).flatMap((r) => expandResult(r)),
        voice: thread.kind === 'voice',
      })));
      setThreadId(thread.kind === 'chat' ? thread.id : newThreadId());
      setPanel(null);
      setDrawer(false);
    } catch {
      refreshThreads(); // gone (deleted elsewhere)
    } finally {
      setOpening(null);
    }
  };

  const removeThread = async (t, e) => {
    e.stopPropagation();
    if (!window.confirm(`Delete “${t.title || 'this conversation'}”?`)) return;
    setThreads((ts) => ts.filter((x) => x.id !== t.id));
    if (t.id === threadId) reset();
    try { await deleteThread(t.id); } catch { refreshThreads(); }
  };

  const freeChats = account.free?.chat;
  const freeVoice = account.free?.voice;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-6 pb-5 pt-6">
        <Link to="/" aria-label="Home"><Logo dark size={30} /></Link>
        <div className="mt-5 flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-brass-400" /><span className="h-px flex-1 border-t border-dashed border-white/15" /><span className="h-1 w-1 rounded-full bg-brass-400" /></div>
      </div>
      <nav className="space-y-0.5 px-3">
        <button onClick={reset} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] text-white/75 transition-colors hover:bg-white/[0.04] hover:text-white">
          <MessageSquarePlus className="h-4 w-4 text-brass-400" /> New conversation
        </button>
        {Object.entries(PANELS).map(([id, p]) => {
          const Icon = p.icon;
          return (
            <button key={id} onClick={() => { setPanel(panel === id ? null : id); setDrawer(false); }}
              className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors',
                panel === id ? 'bg-white/[0.06] text-white' : 'text-white/65 hover:bg-white/[0.04] hover:text-white')}>
              <Icon className="h-4 w-4 text-brass-400" strokeWidth={1.8} /> {p.title}
            </button>
          );
        })}
        <button onClick={() => openVoice()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] text-white/65 transition-colors hover:bg-white/[0.04] hover:text-white">
          <Mic className="h-4 w-4 text-peacock-400" /> Talk live
        </button>
        <Link to="/vault" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] text-white/65 transition-colors hover:bg-white/[0.04] hover:text-white">
          <Lock className="h-4 w-4 text-brass-400" /> Document vault
        </Link>
        <Link to="/" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] text-white/50 transition-colors hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back home
        </Link>
      </nav>
      <div className="mt-6 min-h-0 flex-1 overflow-y-auto px-3">
        <div className="flex items-center gap-2 px-3 text-[10px] font-medium uppercase tracking-[0.24em] text-white/35"><History className="h-3 w-3" /> History</div>
        {threads.length === 0 && (
          <p className="mt-3 px-3 text-[12.5px] leading-relaxed text-white/35">
            Your chats and voice sessions are saved here{account.signedIn ? '' : ' (on this device until you log in)'}.
          </p>
        )}
        <ul className="mt-2 space-y-0.5">
          {threads.map((t) => (
            <li key={t.id}>
              <div role="button" tabIndex={0} onClick={() => openThread(t)}
                onKeyDown={(e) => { if (e.key === 'Enter') openThread(t); }}
                className={cn('group flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-white/[0.04]',
                  t.id === threadId && 'bg-white/[0.06]')}>
                {opening === t.id
                  ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-white/40" />
                  : t.kind === 'voice'
                    ? <Mic className="h-3.5 w-3.5 shrink-0 text-peacock-400/80" />
                    : <MessageSquare className="h-3.5 w-3.5 shrink-0 text-brass-400/80" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] text-white/75">{t.title || (t.kind === 'voice' ? 'Voice session' : 'New chat')}</span>
                  <span className="block truncate text-[10.5px] text-white/30">{when(t.updated_at)}{t.last_message ? ` · ${t.last_message}` : ''}</span>
                </span>
                <button onClick={(e) => removeThread(t, e)} aria-label="Delete conversation"
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-white/30 opacity-0 transition-opacity hover:bg-white/[0.06] hover:text-rani-400 focus:opacity-100 group-hover:opacity-100">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
      {/* account: who's here, or how many free tries are left */}
      <div className="border-t border-white/[0.06] px-5 py-3.5">
        {signedIn && user ? (
          <div className="flex items-center gap-2.5">
            {user.imageUrl
              ? <img src={user.imageUrl} alt="" className="h-7 w-7 rounded-full object-cover" />
              : <span className="grid h-7 w-7 place-items-center rounded-full bg-brass-400 text-[11px] font-semibold text-forest-950">{(user.firstName || '?')[0].toUpperCase()}</span>}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12.5px] text-white/80">{user.firstName}</span>
              <span className="block truncate text-[10.5px] text-white/35">{user.email}</span>
            </span>
            <button onClick={() => { signOut(); setMessages([]); setThreadId(newThreadId()); }} aria-label="Log out" title="Log out"
              className="grid h-7 w-7 place-items-center rounded-full text-white/40 hover:bg-white/[0.05] hover:text-white">
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : configured ? (
          <div>
            {freeChats != null && (
              <p className="mb-2 text-[11px] leading-snug text-white/40">
                Free: {freeChats} chat{freeChats === 1 ? '' : 's'} · {freeVoice ?? 0} voice session{freeVoice === 1 ? '' : 's'} left
              </p>
            )}
            <Link to="/auth?mode=login&next=%2Fchat"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-brass-400 py-2 text-[12.5px] font-medium text-forest-950 transition-colors hover:bg-brass-300">
              <LogIn className="h-3.5 w-3.5" /> Log in to save everything
            </Link>
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-3.5">
        <span className="text-[10px] uppercase tracking-[0.24em] text-white/25">Incredible India</span>
        <button onClick={() => { setDrawer(false); setSos(true); }}
          className="flex items-center gap-1.5 rounded-full bg-rani-500 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.12em] text-white shadow-[0_0_0_5px_rgba(224,69,123,0.14)] transition-colors hover:bg-rani-600"
          aria-label="Emergency SOS">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> SOS
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] overflow-hidden bg-forest-950 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(215,238,78,0.05),transparent_55%),radial-gradient(ellipse_at_90%_100%,rgba(52,190,160,0.05),transparent_50%)]" />

      <div className="relative flex h-full gap-4 p-3 sm:p-4">
        {/* sidebar */}
        <aside className="hidden w-[248px] shrink-0 overflow-hidden rounded-3xl border border-white/[0.07] bg-forest-900/70 backdrop-blur-xl lg:block">{sidebar}</aside>

        {/* conversation */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white/[0.07] bg-forest-900/60 backdrop-blur-xl">
          <header className="flex items-center gap-3 border-b border-white/[0.06] px-5 py-4 sm:px-7">
            <button onClick={() => setDrawer(true)} className="grid h-8 w-8 place-items-center rounded-lg text-white/60 hover:bg-white/5 lg:hidden" aria-label="Menu"><Menu className="h-4 w-4" /></button>
            <div className="flex-1">
              <div className="font-heading font-semibold text-[19px] leading-tight">Conversation</div>
              <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.2em] text-white/40">
                <span className={cn('h-1.5 w-1.5 rounded-full', busy ? 'animate-pulse bg-peacock-400' : 'bg-brass-400')} />{busy ? 'Thinking' : 'Ready'}
              </div>
            </div>
            <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-white/35">{prompts.length} prompts</div>
          </header>

          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
            {messages.length === 0 ? (
              <div className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center px-6 py-10 text-center">
                <div className="tabular-nums text-[11px] tracking-[0.3em] text-white/35">27.17° N · 78.04° E</div>
                <h1 className="mt-4 font-heading font-semibold text-[40px] leading-[1.05] text-white sm:text-[46px]">Where shall we <em className="text-brass-400">go?</em></h1>
                <p className="mt-3 max-w-md text-[14px] leading-relaxed text-white/55">Itineraries, fares, stays and seasons across India. Ask in plain Hindi, English or Hinglish, and I'll work it out.</p>
                <div className="my-8 flex w-full max-w-md items-center gap-2 text-brass-400">
                  <span className="h-1 w-1 rounded-full bg-brass-400" /><span className="h-px flex-1 border-t border-dashed border-white/15" />
                  <Plane className="h-3.5 w-3.5" /><span className="h-px flex-1 border-t border-dashed border-white/15" /><span className="h-1 w-1 rounded-full bg-brass-400" />
                </div>
                <div className="grid w-full gap-3 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s.text} onClick={() => send(s.text)}
                      className="group rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3.5 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-brass-400/30 hover:bg-white/[0.04]">
                      <div className="flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.2em] text-brass-400">
                        <s.icon className="h-3.5 w-3.5" />{s.tag}<span className="h-px flex-1 border-t border-dashed border-white/10" />
                      </div>
                      <div className="mt-2 text-[13.5px] text-white/85">{s.text}</div>
                    </button>
                  ))}
                </div>
                <div className="mt-7 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[10px] font-medium uppercase tracking-[0.18em] text-white/35">
                  {FEATURES.map((f) => <span key={f}>{f}</span>)}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-6 px-5 py-7 sm:px-8">
                {messages.map((m, i) => <Message key={i} m={m} isLast={i === messages.length - 1} onOpenPanorama={setPano} />)}
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.06] px-4 pb-3 pt-4 sm:px-7">
            <form onSubmit={(e) => { e.preventDefault(); send(); }}
              className="mx-auto flex max-w-3xl items-end gap-2 rounded-[26px] border border-white/[0.09] bg-forest-950/50 py-2 pl-5 pr-2 transition-colors focus-within:border-brass-400/35">
              <textarea ref={inputRef} rows={1} value={input} onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                placeholder="Ask about routes, fares, stays or seasons"
                className="max-h-36 min-h-[40px] flex-1 resize-none bg-transparent py-2.5 text-[14px] text-white placeholder:text-white/30 focus:outline-none" />
              <button type="button" onClick={() => openVoice()} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 text-white/60 transition-colors hover:text-peacock-300" aria-label="Talk live">
                <Mic className="h-4 w-4" />
              </button>
              {busy ? (
                <button type="button" onClick={stop} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 text-white/70 hover:text-white" aria-label="Stop"><Square className="h-3.5 w-3.5 fill-current" /></button>
              ) : (
                <button type="submit" disabled={!input.trim()} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brass-400 text-forest-950 transition-all hover:bg-brass-300 disabled:bg-white/[0.06] disabled:text-white/30" aria-label="Send"><Send className="h-4 w-4" /></button>
              )}
            </form>
            <div className="mt-2 text-center text-[10px] uppercase tracking-[0.2em] text-white/25">Enter to send · Shift + Enter for a new line</div>
          </div>
        </section>

        {/* tool panel */}
        <AnimatePresence>
          {panel && (
            <motion.aside key="panel" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.4, ease }}
              className="absolute inset-3 z-30 overflow-hidden rounded-3xl border border-white/[0.07] bg-forest-900/95 backdrop-blur-xl sm:inset-auto sm:bottom-4 sm:right-4 sm:top-4 sm:w-[380px] xl:static xl:w-[380px] xl:shrink-0 xl:bg-forest-900/70">
              <ToolPanel key={panel} id={panel} onClose={() => setPanel(null)} ask={send} openVoice={openVoice} />
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      <SosSheet open={sos} onClose={() => setSos(false)} reason={sosReason} />
      <LoginGate open={!!gate} kind="chat" message={gate?.message} onClose={() => setGate(null)} />
      {/* mobile drawer */}
      <AnimatePresence>
        {drawer && (
          <>
            <motion.div key="scrim" className="absolute inset-0 z-40 bg-black/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside key="drawer" className="absolute inset-y-0 left-0 z-50 w-[280px] border-r border-white/[0.07] bg-forest-900 lg:hidden" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ duration: 0.35, ease }}>
              <button onClick={() => setDrawer(false)} className="absolute right-3 top-5 grid h-8 w-8 place-items-center rounded-full text-white/50" aria-label="Close menu"><X className="h-4 w-4" /></button>
              {sidebar}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* full-screen 360 */}
      <AnimatePresence>
        {pano && (
          <motion.div key="pano" className="fixed inset-0 z-[60] bg-forest-950" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6, ease }}>
            <Immersive360 scene={pano} />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-forest-950/80 to-transparent" />
            <div className="absolute left-6 top-5">
              <div className="text-[10.5px] uppercase tracking-[0.22em] text-brass-300">360° view</div>
              <div className="font-heading font-semibold text-[24px]">{pano.name}</div>
              {pano.attribution && <div className="text-[10px] text-white/35">{pano.attribution}</div>}
            </div>
            <div className="absolute right-5 top-5 flex gap-2">
              <button onClick={() => openVoice(pano.name)} className="flex items-center gap-1.5 rounded-full bg-brass-400 px-4 py-2 text-[12.5px] font-medium text-forest-950"><Mic className="h-3.5 w-3.5" /> Live guide</button>
              <button onClick={() => setPano(null)} className="grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-forest-950/50 text-white/80 backdrop-blur-xl" aria-label="Close 360 view"><X className="h-4 w-4" /></button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
