import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useScroll, useMotionValueEvent } from 'framer-motion';
import { useNavigate, Link } from 'react-router-dom';
import { useSmartAuth } from '../components/auth/AuthProvider';
import {
  Plane, Train, Building2, Mic, MapPin, Languages, Wallet, CloudSun, ArrowRight,
  ArrowUpRight, Rotate3d, Route, Landmark, Menu, X, ScanEye, ShieldCheck, Utensils, Search,
  MessageSquare,
} from 'lucide-react';
import { Logo } from '../components/brand/Logo';
import { IMG, DESTINATIONS } from '../components/brand/media';
import { Reveal } from '../components/fx/Motion';

/* Daylight theme: paper background, lagoon-teal ink, a single clay accent.
   Headings use Inter Tight at weight 500 — thin strokes, tight tracking. */

const HERO_SLIDES = [
  { img: IMG.tajReflection(1600),   name: 'Taj Mahal',       place: 'Agra, Uttar Pradesh' },
  { img: IMG.keralaHouseboat(1600), name: 'Backwaters',      place: 'Alleppey, Kerala' },
  { img: IMG.ladakhRoad(1600),      name: 'Road to Leh',     place: 'Ladakh' },
  { img: IMG.hawaMahalNight(1600),  name: 'Hawa Mahal',      place: 'Jaipur, Rajasthan' },
  { img: IMG.varanasiGhats(1600),   name: 'Dashashwamedh',   place: 'Varanasi, Uttar Pradesh' },
];

const SUGGESTIONS = [
  'Mujhe Kalpa dekhna hai',
  '5 days in Kerala under ₹30k',
  'Lucknow station se sasta kaise ghumein?',
  'Best time to visit Spiti?',
];

const NAV = [
  { href: '#guide', label: '360° guide' },
  { href: '#voice', label: 'Voice agent' },
  { href: '#destinations', label: 'Destinations' },
  { href: '#how', label: 'How it works' },
];

const H2 = ({ children, className = '' }) => (
  <h2 className={`font-heading text-[28px] font-medium leading-[1.1] tracking-[-0.025em] text-lagoon-900 md:text-[38px] ${className}`}>
    {children}
  </h2>
);

const Eyebrow = ({ children }) => (
  <div className="mb-4 text-[12px] font-medium uppercase tracking-[0.16em] text-clay-500">{children}</div>
);

/* ═══════════════════════════════════════════════════════════════════════════ */
export const LandingPage = () => {
  const navigate = useNavigate();
  const { user } = useSmartAuth();

  useEffect(() => {
    if (user && !user.id.startsWith('mock_')) navigate('/chat');
  }, [user, navigate]);

  const toChat = (q) => navigate(q ? `/chat?q=${encodeURIComponent(q)}` : '/chat');
  const toVoice = (place) => navigate(place ? `/voice?place=${encodeURIComponent(place)}` : '/voice');

  return (
    <div className="relative min-h-screen bg-paper font-sans text-stone-800">
      <NavBar onStart={() => toChat()} />
      <Hero onAsk={toChat} onVoice={() => toVoice()} />
      <PlaceStrip onPick={toVoice} />
      <LiveGuideSection onStart={() => toVoice('Varanasi')} />
      <VoiceSection onStart={() => toVoice()} />
      <DestinationsSection onPick={toVoice} />
      <HowItWorks />
      <CapabilitiesSection />
      <FinalCTA onChat={() => toChat()} onVoice={() => toVoice()} />
      <Footer />
    </div>
  );
};

/* ─── Navigation ──────────────────────────────────────────────────────────── */
const NavBar = ({ onStart }) => {
  const { scrollY } = useScroll();
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  useMotionValueEvent(scrollY, 'change', (v) => setSolid(v > 20));

  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
      solid ? 'border-b border-stone-200/80 bg-paper/85 backdrop-blur-lg' : 'bg-transparent'
    }`}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:px-8">
        <Link to="/" aria-label="NuraTravel home"><Logo size={30} /></Link>

        <nav className="hidden items-center gap-7 lg:flex">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="text-[14px] text-stone-600 transition-colors hover:text-lagoon-800">
              {n.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link to="/auth?mode=login" className="rounded-full px-4 py-2 text-[14px] text-stone-700 transition-colors hover:text-lagoon-800">
            Log in
          </Link>
          <button onClick={onStart} className="cta-primary rounded-full px-4 py-2 text-[14px] font-medium transition-colors">
            Start planning
          </button>
        </div>

        <button onClick={() => setOpen((v) => !v)} className="rounded-lg p-2 text-stone-700 md:hidden" aria-label="Menu">
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            className="mx-4 mb-3 flex flex-col gap-1 rounded-2xl border border-stone-200 bg-white p-3 shadow-card md:hidden"
          >
            {NAV.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-[14px] text-stone-700 hover:bg-stone-50">
                {n.label}
              </a>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Link to="/auth?mode=login" className="rounded-lg border border-stone-200 px-3 py-2.5 text-center text-[14px] text-stone-700">Log in</Link>
              <button onClick={onStart} className="cta-primary rounded-lg px-3 py-2.5 text-[14px]">Start</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

/* ─── Hero ────────────────────────────────────────────────────────────────── */
const Hero = ({ onAsk, onVoice }) => {
  const [slide, setSlide] = useState(0);
  const [q, setQ] = useState('');

  useEffect(() => {
    const t = setInterval(() => setSlide((s) => (s + 1) % HERO_SLIDES.length), 6000);
    return () => clearInterval(t);
  }, []);

  const current = HERO_SLIDES[slide];
  const submit = (e) => { e.preventDefault(); onAsk(q.trim()); };

  return (
    <section className="relative overflow-hidden pt-28 md:pt-32">
      <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-lagoon-100/70 blur-[110px]" />
      <div className="pointer-events-none absolute -left-32 top-40 h-[380px] w-[380px] rounded-full bg-clay-100/60 blur-[110px]" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 md:px-8 lg:grid-cols-[1.05fr_1fr] lg:pb-28">
        <div>
          <motion.h1
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
            className="font-heading text-[38px] font-medium leading-[1.05] tracking-[-0.035em] text-lagoon-900 sm:text-[48px] lg:text-[56px]"
          >
            See India first.
            <br />
            <span className="text-clay-500">Then go.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.6 }}
            className="mt-5 max-w-lg text-[16px] leading-[1.65] text-stone-600"
          >
            Nura is a travel guide you can talk to — in Hindi, Hinglish or English. Ask to see a place and she opens
            the view, tells you when to go and what to pack, then finds the cheapest train, bus or stay.
          </motion.p>

          <motion.form
            onSubmit={submit}
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.6 }}
            className="mt-8 flex max-w-xl items-center gap-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-card focus-within:border-lagoon-400"
          >
            <Search size={17} className="ml-2 shrink-0 text-stone-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Where do you want to go?"
              className="min-w-0 flex-1 bg-transparent py-2 text-[15px] text-stone-800 outline-none placeholder:text-stone-400"
              aria-label="Ask Nura"
            />
            <button type="button" onClick={onVoice} title="Talk instead"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lagoon-700 transition-colors hover:bg-lagoon-50">
              <Mic size={17} />
            </button>
            <button type="submit" className="cta-primary flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-[14px] font-medium transition-colors">
              Ask <ArrowRight size={15} />
            </button>
          </motion.form>

          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35, duration: 0.6 }}
            className="mt-4 flex max-w-xl flex-wrap gap-2"
          >
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => onAsk(s)}
                className="rounded-full border border-stone-200 bg-white/70 px-3 py-1.5 text-[13px] text-stone-600 transition-colors hover:border-lagoon-200 hover:text-lagoon-800">
                {s}
              </button>
            ))}
          </motion.div>

          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-stone-500">
            <span className="flex items-center gap-1.5"><Rotate3d size={14} className="text-lagoon-600" /> Free 360° views</span>
            <span className="flex items-center gap-1.5"><Languages size={14} className="text-lagoon-600" /> हिंदी · Hinglish · English</span>
            <span className="flex items-center gap-1.5"><Wallet size={14} className="text-lagoon-600" /> Cheapest options first</span>
          </div>
        </div>

        {/* Photo stack */}
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15, duration: 0.8 }}
          className="relative"
        >
          <div className="relative aspect-[4/5] overflow-hidden rounded-[28px] bg-stone-200 shadow-[0_30px_60px_-30px_rgba(10,46,43,0.45)] sm:aspect-[5/5] lg:aspect-[4/5]">
            {HERO_SLIDES.map((s, i) => (
              <motion.img
                key={s.name}
                src={s.img}
                alt={`${s.name}, ${s.place}`}
                className="absolute inset-0 h-full w-full object-cover"
                initial={false}
                animate={{ opacity: i === slide ? 1 : 0, scale: i === slide ? 1.04 : 1 }}
                transition={{ opacity: { duration: 1.2 }, scale: { duration: 7, ease: 'linear' } }}
                loading={i === 0 ? 'eager' : 'lazy'}
              />
            ))}
            <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/45 to-transparent" />
            <AnimatePresence mode="wait">
              <motion.div
                key={current.name}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.4 }}
                className="absolute bottom-5 left-5 text-white"
              >
                <div className="text-[17px] font-medium tracking-[-0.01em]">{current.name}</div>
                <div className="mt-0.5 flex items-center gap-1 text-[12px] text-white/80"><MapPin size={11} /> {current.place}</div>
              </motion.div>
            </AnimatePresence>
            <div className="absolute bottom-6 right-5 flex gap-1.5">
              {HERO_SLIDES.map((s, i) => (
                <button key={s.name} onClick={() => setSlide(i)} aria-label={`Show ${s.name}`}
                  className={`h-1.5 rounded-full transition-all ${i === slide ? 'w-5 bg-white' : 'w-1.5 bg-white/50'}`} />
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

/* ─── Place strip ─────────────────────────────────────────────────────────── */
const STRIP = ['Kalpa', 'Hampi', 'Varanasi', 'Munnar', 'Spiti', 'Jaisalmer', 'Gokarna', 'Ziro', 'Khajuraho', 'Tawang', 'Rann of Kutch', 'Coorg', 'Orchha', 'Majuli', 'Chopta', 'Pondicherry'];

const PlaceStrip = ({ onPick }) => (
  <div className="border-y border-stone-200 bg-white py-5">
    <div className="mask-fade-x flex overflow-hidden">
      <div className="flex shrink-0 animate-marquee items-center gap-8 pr-8 hover:[animation-play-state:paused]">
        {[...STRIP, ...STRIP].map((n, i) => (
          <button key={i} onClick={() => onPick(n)}
            className="flex items-center gap-8 whitespace-nowrap text-[15px] text-stone-500 transition-colors hover:text-lagoon-800">
            {n}
            <span className="h-1 w-1 rounded-full bg-clay-400" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  </div>
);

/* ─── Live 360° guide ─────────────────────────────────────────────────────── */
const NARRATION = 'Aap Dashashwamedh Ghat par khade hain. Thoda right dekhiye — wahan shaam ko Ganga Aarti hoti hai. Boat ride subah 6 baje sabse sundar lagti hai…';

const LiveGuideSection = ({ onStart }) => {
  const [typed, setTyped] = useState('');
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!started) return undefined;
    let i = 0;
    const t = setInterval(() => {
      i += 1;
      setTyped(NARRATION.slice(0, i));
      if (i >= NARRATION.length) clearInterval(t);
    }, 26);
    return () => clearInterval(t);
  }, [started]);

  return (
    <section id="guide" className="bg-lagoon-50 py-24 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <div className="max-w-2xl">
          <Reveal><Eyebrow>Live 360° guide</Eyebrow></Reveal>
          <Reveal><H2>Say “mujhe Varanasi dikhao”. Look around while she talks.</H2></Reveal>
          <Reveal delay={0.1}>
            <p className="mt-4 max-w-xl text-[16px] leading-[1.65] text-stone-600">
              Nura opens a panoramic view of the place and narrates it like a local would. Ask her to turn left or right,
              interrupt with a question, or jump straight to trains and stays.
            </p>
          </Reveal>
        </div>

        <motion.div
          onViewportEnter={() => setStarted(true)}
          viewport={{ once: true, margin: '-120px' }}
          initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}
          className="relative mt-12 aspect-[16/10] overflow-hidden rounded-[24px] border border-lagoon-100 bg-stone-200 shadow-[0_30px_60px_-30px_rgba(10,46,43,0.4)] md:aspect-[21/9]"
        >
          <div
            className="absolute inset-0 animate-pano-pan"
            style={{ backgroundImage: `url(${IMG.varanasiGhats(2400)})`, backgroundSize: '180% auto', backgroundRepeat: 'no-repeat' }}
          />
          <div className="absolute left-4 top-4 rounded-xl bg-white/95 px-3 py-2 shadow-card md:left-6 md:top-6">
            <div className="text-[13px] font-medium text-stone-800">Dashashwamedh Ghat</div>
            <div className="flex items-center gap-1 text-[11px] text-stone-500"><MapPin size={10} /> Varanasi, Uttar Pradesh</div>
          </div>

          <div className="absolute inset-x-3 bottom-3 md:inset-x-auto md:bottom-6 md:left-6 md:w-[420px]">
            <div className="rounded-2xl bg-white/95 p-4 shadow-card backdrop-blur">
              <div className="mb-1.5 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-lagoon-600">
                <span className="h-1.5 w-1.5 rounded-full bg-lagoon-400" /> Nura is speaking
              </div>
              <p className="min-h-[58px] text-[13.5px] leading-relaxed text-stone-700">
                {typed}
                <span className="ml-0.5 inline-block h-3.5 w-[1.5px] translate-y-[2px] animate-pulse bg-lagoon-600" />
              </p>
            </div>
          </div>
          <div className="absolute bottom-6 right-6 hidden items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-[11px] text-stone-600 md:flex">
            <ScanEye size={12} /> Drag to look around
          </div>
        </motion.div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            { icon: Rotate3d, title: 'Any place in India', body: 'Monuments, ghats, treks, beaches and hill towns — real open-licence imagery, never stock filler.' },
            { icon: Mic, title: 'A guide who listens', body: '“Thoda left dikhao”, “yahan khana kya famous hai?” — interrupt any time, in your language.' },
            { icon: Route, title: 'From looking to going', body: 'Season, packing list, cheapest train or bus and stays for solo or group — in the same conversation.' },
          ].map((f, i) => (
            <Reveal key={f.title} delay={i * 0.08}>
              <div className="h-full rounded-2xl border border-lagoon-100 bg-white p-6">
                <f.icon size={19} className="mb-4 text-lagoon-600" strokeWidth={1.75} />
                <div className="mb-1 text-[15px] font-medium text-stone-900">{f.title}</div>
                <p className="text-[14px] leading-relaxed text-stone-500">{f.body}</p>
              </div>
            </Reveal>
          ))}
        </div>

        <div className="mt-10">
          <button onClick={onStart} className="cta-primary inline-flex items-center gap-2 rounded-full px-5 py-3 text-[14px] font-medium transition-colors">
            Start a live tour <ArrowUpRight size={15} />
          </button>
        </div>
      </div>
    </section>
  );
};

/* ─── Voice + chat ────────────────────────────────────────────────────────── */
const VoiceSection = ({ onStart }) => {
  const chat = [
    { role: 'user', text: 'Mujhe Kalpa dekhna hai.' },
    { role: 'agent', text: 'Arre wah, Kalpa! Kinnaur mein hai — saamne Kinnaur Kailash ki choti dikh rahi hai. Akele ja rahe ho ya group mein?' },
    { role: 'user', text: 'Group mein, Delhi se.' },
    { role: 'agent', text: 'Sabse sasta: Delhi se Shimla ki overnight bus, phir HRTC se Reckong Peo. Abhi dikhati hoon…' },
  ];

  return (
    <section id="voice" className="bg-paper py-24 md:py-28">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 md:px-8 lg:grid-cols-2">
        <div>
          <Reveal><Eyebrow>Voice-first</Eyebrow></Reveal>
          <Reveal><H2>Talk the way you talk to a friend.</H2></Reveal>
          <Reveal delay={0.1}>
            <p className="mt-4 max-w-lg text-[16px] leading-[1.65] text-stone-600">
              Switch languages mid-sentence, change your mind, cut her off. Nura answers out loud in a natural voice
              and keeps your budget, group size and dates in mind the whole way.
            </p>
          </Reveal>
          <Reveal delay={0.15}>
            <div className="mt-8 flex flex-wrap gap-2">
              {['Hindi', 'Hinglish', 'English', 'தமிழ்', 'বাংলা', 'मराठी', 'ગુજરાતી', 'ಕನ್ನಡ'].map((l) => (
                <span key={l} className="rounded-full border border-stone-200 bg-white px-3 py-1 text-[13px] text-stone-600">{l}</span>
              ))}
            </div>
          </Reveal>
          <Reveal delay={0.2}>
            <button onClick={onStart} className="cta-clay mt-8 inline-flex items-center gap-2 rounded-full px-5 py-3 text-[14px] font-medium transition-colors">
              <Mic size={15} /> Talk to Nura
            </button>
          </Reveal>
        </div>

        <div className="rounded-[24px] border border-stone-200 bg-white p-5 shadow-card md:p-6">
          <div className="mb-4 flex items-center justify-between border-b border-stone-100 pb-3">
            <div className="flex items-center gap-2 text-[13px] text-stone-700">
              <span className="h-2 w-2 rounded-full bg-lagoon-400" /> Live conversation
            </div>
            <span className="text-[12px] text-stone-400">Hinglish</span>
          </div>
          <div className="space-y-3">
            {chat.map((m, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ delay: 0.15 + i * 0.35, duration: 0.45 }}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed ${
                  m.role === 'user' ? 'rounded-br-md bg-lagoon-800 text-white' : 'rounded-bl-md bg-stone-100 text-stone-700'
                }`}>
                  {m.text}
                </div>
              </motion.div>
            ))}
          </div>
          <motion.div
            initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            transition={{ delay: 1.6, duration: 0.45 }}
            className="mt-4 grid grid-cols-3 gap-2"
          >
            {[
              { icon: Train, k: 'Bus · Delhi → Shimla', v: '~₹900' },
              { icon: Building2, k: 'Homestay / night', v: '~₹1,200' },
              { icon: CloudSun, k: 'Kalpa now', v: '−2° to 9°' },
            ].map((c) => (
              <div key={c.k} className="rounded-xl border border-stone-200 p-3">
                <c.icon size={14} className="mb-1.5 text-lagoon-600" />
                <div className="text-[11px] leading-tight text-stone-500">{c.k}</div>
                <div className="mt-0.5 text-[14px] font-medium text-stone-900">{c.v}</div>
              </div>
            ))}
          </motion.div>
          <p className="mt-3 text-[11px] text-stone-400">Illustrative example. Live answers use real weather, routes and listings.</p>
        </div>
      </div>
    </section>
  );
};

/* ─── Destinations ────────────────────────────────────────────────────────── */
const DestinationsSection = ({ onPick }) => {
  const picks = DESTINATIONS.slice(0, 8);
  return (
    <section id="destinations" className="border-t border-stone-200 bg-white py-24 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-xl">
            <Reveal><Eyebrow>Destinations</Eyebrow></Reveal>
            <Reveal><H2>Pick a place. Nura takes you there.</H2></Reveal>
          </div>
          <Reveal delay={0.1}>
            <p className="max-w-sm text-[14px] leading-relaxed text-stone-500">
              Tap any card to open its live guided view.
            </p>
          </Reveal>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {picks.map((d, i) => (
            <Reveal key={d.name} delay={(i % 4) * 0.06}>
              <button onClick={() => onPick(d.name)} className="group block w-full text-left">
                <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-stone-200">
                  <img src={d.img(900)} alt={`${d.name}, ${d.state}`} loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
                  <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] text-stone-700">{d.tag}</span>
                </div>
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[15px] font-medium text-stone-900">{d.name}</div>
                    <div className="text-[13px] text-stone-500">{d.state}</div>
                  </div>
                  <ArrowUpRight size={16} className="mt-0.5 text-stone-400 transition-colors group-hover:text-lagoon-700" />
                </div>
              </button>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ─── How it works ────────────────────────────────────────────────────────── */
const HowItWorks = () => (
  <section id="how" className="bg-paper py-24 md:py-28">
    <div className="mx-auto max-w-7xl px-5 md:px-8">
      <div className="mb-12 max-w-xl">
        <Reveal><Eyebrow>How it works</Eyebrow></Reveal>
        <Reveal><H2>Three steps, one conversation.</H2></Reveal>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[
          { n: '01', icon: MessageSquare, title: 'Tell Nura the idea', body: '“Weekend from Bangalore under ₹10k” is enough. She asks the follow-ups that matter.' },
          { n: '02', icon: ScanEye, title: 'Look before you leap', body: 'See the place in a panoramic view while she explains the season, food and hidden spots.' },
          { n: '03', icon: Route, title: 'Leave with a plan', body: 'Cheapest routes, stays for your group, a day-by-day plan and booking links that work.' },
        ].map((s, i) => (
          <Reveal key={s.n} delay={i * 0.08}>
            <div className="h-full rounded-2xl border border-stone-200 bg-white p-7">
              <div className="mb-6 flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-lagoon-50 text-lagoon-700">
                  <s.icon size={18} strokeWidth={1.75} />
                </span>
                <span className="font-mono text-[12px] text-stone-400">{s.n}</span>
              </div>
              <div className="mb-1.5 text-[16px] font-medium text-stone-900">{s.title}</div>
              <p className="text-[14px] leading-relaxed text-stone-500">{s.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </div>
  </section>
);

/* ─── Capabilities ────────────────────────────────────────────────────────── */
const CapabilitiesSection = () => {
  const caps = [
    { icon: Train, title: 'Trains & buses', body: 'Routes, local buses and the cheapest way between two points.' },
    { icon: Plane, title: 'Flights', body: 'Fares where live data exists, honest estimates where it doesn’t.' },
    { icon: Building2, title: 'Stays', body: 'Hostels, homestays and hotels — split for solo or group.' },
    { icon: Wallet, title: 'Budget split', body: 'Every rupee across travel, stay, food and fun.' },
    { icon: CloudSun, title: 'Weather & season', body: 'Is now a good time, and what to pack for it.' },
    { icon: Utensils, title: 'Food & cafés', body: 'What locals eat, where, and the markets worth a walk.' },
    { icon: Landmark, title: 'Hidden gems', body: 'The places guidebooks skip, from a knowledge graph of India.' },
    { icon: ShieldCheck, title: 'Safety', body: 'Local emergency numbers and practical tips, instantly.' },
  ];
  return (
    <section className="border-t border-stone-200 bg-white py-24 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <div className="mb-12 max-w-xl">
          <Reveal><Eyebrow>Everything in one place</Eyebrow></Reveal>
          <Reveal><H2>A full travel desk that speaks your language.</H2></Reveal>
        </div>
        <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {caps.map((c, i) => (
            <Reveal key={c.title} delay={(i % 4) * 0.05}>
              <div>
                <c.icon size={20} className="mb-3 text-lagoon-600" strokeWidth={1.75} />
                <div className="mb-1 text-[15px] font-medium text-stone-900">{c.title}</div>
                <p className="text-[14px] leading-relaxed text-stone-500">{c.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ─── Final CTA ───────────────────────────────────────────────────────────── */
const FinalCTA = ({ onChat, onVoice }) => (
  <section className="bg-paper px-5 py-24 md:px-8 md:py-28">
    <div className="mx-auto max-w-5xl overflow-hidden rounded-[28px] bg-gradient-to-br from-lagoon-100 via-lagoon-50 to-clay-50 px-6 py-16 text-center md:px-12">
      <Reveal><H2 className="md:text-[44px]">Kahan chalein?</H2></Reveal>
      <Reveal delay={0.1}>
        <p className="mx-auto mt-4 max-w-md text-[16px] leading-relaxed text-stone-600">
          Start free. Every 360° view is free, and you can talk or type — whichever is easier.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button onClick={onVoice} className="cta-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-medium transition-colors">
            <Mic size={15} /> Talk live
          </button>
          <button onClick={onChat} className="inline-flex items-center gap-2 rounded-full border border-lagoon-200 bg-white px-6 py-3 text-[14px] font-medium text-lagoon-800 transition-colors hover:border-lagoon-400">
            <MessageSquare size={15} /> Open chat planner
          </button>
        </div>
      </Reveal>
    </div>
  </section>
);

/* ─── Footer ──────────────────────────────────────────────────────────────── */
const Footer = () => (
  <footer className="border-t border-stone-200 bg-white pb-10 pt-14 text-stone-500">
    <div className="mx-auto grid max-w-7xl gap-10 px-5 md:grid-cols-4 md:px-8">
      <div className="md:col-span-2">
        <Logo size={30} />
        <p className="mt-4 max-w-sm text-[14px] leading-relaxed">
          A voice travel guide built for India — see a place, plan it and book it, all in one conversation.
        </p>
      </div>
      <div>
        <div className="mb-3 text-[12px] font-medium uppercase tracking-[0.14em] text-stone-800">Explore</div>
        <ul className="space-y-2 text-[14px]">
          {NAV.map((n) => <li key={n.href}><a href={n.href} className="transition-colors hover:text-lagoon-700">{n.label}</a></li>)}
        </ul>
      </div>
      <div>
        <div className="mb-3 text-[12px] font-medium uppercase tracking-[0.14em] text-stone-800">Account</div>
        <ul className="space-y-2 text-[14px]">
          <li><Link to="/auth?mode=login" className="transition-colors hover:text-lagoon-700">Log in</Link></li>
          <li><Link to="/auth?mode=signup" className="transition-colors hover:text-lagoon-700">Sign up</Link></li>
          <li><Link to="/chat" className="transition-colors hover:text-lagoon-700">Chat planner</Link></li>
          <li><Link to="/voice" className="transition-colors hover:text-lagoon-700">Talk live</Link></li>
        </ul>
      </div>
    </div>
    <div className="mx-auto mt-12 flex max-w-7xl flex-col items-center justify-between gap-2 border-t border-stone-200 px-5 pt-6 text-[12px] md:flex-row md:px-8">
      <span>© {new Date().getFullYear()} NuraTravel</span>
      <span>Map data © OpenStreetMap contributors · Place data Wikidata (CC0)</span>
    </div>
  </footer>
);
