import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform, useMotionValueEvent } from 'framer-motion';
import { useNavigate, Link } from 'react-router-dom';
import { FloatingSOS } from '../components/safety/SosModal';
import { useSmartAuth } from '../components/auth/AuthProvider';
import {
  Train, Building2, Mic, MapPin, Wallet, CloudSun, ArrowUpRight, ArrowRight, Rotate3d, Route, Menu, X, ChevronDown,
  ScanEye, ShieldCheck, MessageSquare, Search, Lock, Landmark, Car, Languages, CalendarDays, Volume2, VolumeX,
} from 'lucide-react';
import { Logo } from '../components/brand/Logo';
import { InlineLinks, MENU_FLAT, MoreMenu } from '../components/site/SiteMenu';
import { IMG, DESTINATIONS, CREDITS } from '../components/brand/media';
import { Reveal } from '../components/fx/Motion';
import { startMusic, stopMusic, pauseMusic, isPlaying, switchedOff, onMusicChange } from '../lib/heroSound';

/* Public homepage — "sage & lime".
   Sage paper, deep pine ink, one zesty lime accent. Every photo sits in a frame with soft 28–36 px corners
   and hairline white borders; type is Inter Tight at weight 300 with tight tracking: thin and sharp.
   The page scrolls as a story: hero → what Safar is → a live 360° guide (pinned) → destinations (a rail
   that moves sideways as you scroll down) → voice → everything else → how it works → go. */

const EASE = [0.2, 0.8, 0.2, 1];


// each link opens its own page (the homepage sections are previews of them)
const NAV = MENU_FLAT.map((m) => ({ href: m.to, label: m.label }));

const Eyebrow = ({ children, light = false }) => (
  <div className={`mb-5 flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.2em] ${light ? 'text-white/70' : 'text-pine-500'}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${light ? 'bg-zest-400' : 'bg-pine-700'}`} />
    {children}
  </div>
);

const H2 = ({ children, className = '', light = false }) => (
  <h2 className={`font-heading text-[34px] font-light leading-[1.02] tracking-[-0.04em] md:text-[52px] ${light ? 'text-white' : 'text-pine-900'} ${className}`}>
    {children}
  </h2>
);

/* lime pill with a white arrow disc, as on the reference */
const ZestButton = ({ children, onClick, className = '' }) => (
  <button onClick={onClick} className={`group btn-zest py-1.5 pl-5 pr-1.5 text-[14px] font-medium ${className}`}>
    {children}
    <span className="arrow-dot h-9 w-9"><ArrowUpRight size={16} strokeWidth={1.75} /></span>
  </button>
);

const useTyping = (text, on, speed = 24) => {
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (!on) return undefined;
    let i = 0;
    const t = setInterval(() => {
      i += 1;
      setTyped(text.slice(0, i));
      if (i >= text.length) clearInterval(t);
    }, speed);
    return () => clearInterval(t);
  }, [on, text, speed]);
  return typed;
};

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
    <div className="relative min-h-screen bg-meadow-100 font-sans text-pine-900 selection:bg-zest-300/70">
      <NavBar onStart={() => toChat()} />
      <Hero onAsk={toChat} onVoice={() => toVoice()} />
      <Statement />
      <GuideShowcase onStart={() => toVoice('Varanasi')} />
      <DestinationsRail onPick={toVoice} />
      <VoiceSection onStart={() => toVoice()} />
      <Features onChat={() => toChat()} />
      <HowItWorks />
      <FinalCTA onChat={() => toChat()} onVoice={() => toVoice()} />
      <Footer />
      <FloatingSOS />
    </div>
  );
};

/* ─── Navigation: a floating glass pill; clear over the hero photo, frosted light below it ── */
const NavBar = ({ onStart }) => {
  const { scrollY } = useScroll();
  const [overHero, setOverHero] = useState(true);
  const [open, setOpen] = useState(false);
  const closeMenu = useCallback(() => setOpen(false), []);
  const moreRef = useRef(null);
  useMotionValueEvent(scrollY, 'change', (v) => setOverHero(v < window.innerHeight - 110));

  const light = overHero;
  return (
    <header className="fixed inset-x-0 top-0 z-50 px-5 pt-5 sm:px-8 sm:pt-7">
      <div className={`mx-auto flex h-[58px] max-w-[1180px] items-center justify-between rounded-full py-2 pl-4 pr-2 transition-colors duration-500 ${
        light ? 'frost' : 'border border-white/80 bg-meadow-50/80 shadow-[0_10px_40px_-20px_rgba(11,22,16,0.35)] backdrop-blur-xl'
      }`}>
        <Link to="/" aria-label="Safar home"><Logo dark={light} size={30} /></Link>

        <nav className="hidden items-center gap-0.5 lg:flex">
          <InlineLinks light={light} />
        </nav>

        <div className="hidden items-center gap-1 md:flex">
          <Link to="/auth?mode=login"
            className={`hidden rounded-full px-4 py-2 xl:inline-block text-[13.5px] transition-colors ${light ? 'text-white/85 hover:text-white' : 'text-pine-600 hover:text-pine-900'}`}>
            Log in
          </Link>
          <ZestButton onClick={onStart} className="text-[13.5px]">Start planning</ZestButton>
        </div>

        <button ref={moreRef} onClick={() => setOpen((v) => !v)} aria-label="More pages" aria-expanded={open} aria-haspopup="dialog"
          className={`ml-1 flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors ${
            open ? 'border-pine-900 bg-pine-900 text-white' : light ? 'border-white/30 text-white hover:bg-white/10' : 'border-pine-900/15 text-pine-900 hover:bg-white'}`}>
          <Menu size={16} className="lg:hidden" /><span className="hidden sm:inline">More</span>
          <ChevronDown size={15} className={`hidden transition-transform sm:block ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      <MoreMenu open={open} onClose={closeMenu} anchorRef={moreRef} />
    </header>
  );
};

/* ─── Hero: a cinematic reel of six places (4K footage, one 4K still), each with its own line ─────
   Footage: Pexels (free licence). The speaker plays background music (lib/heroSound.js); the first
   click on a place thumbnail also brings it in. */
const SLIDE_MS = 10000;
const SLIDES = [
  { id: 'agra', ghost: 'आगरा', coords: '27.17° N · 78.04° E', place: 'Taj Mahal · Agra',
    title: 'See India before', accent: 'you even go.',
    body: 'Sunrise on white marble. Stand inside it in 360°, then let Safar plan the cheapest way there.',
    video: 'https://videos.pexels.com/video-files/19717370/19717370-uhd_3840_2160_30fps.mp4',
    poster: IMG.tajClassic, tour: '/360?tour=taj-mahal', ask: 'Plan a weekend in Agra' },
  { id: 'varanasi', ghost: 'काशी', coords: '25.31° N · 83.01° E', place: 'The ghats · Varanasi',
    title: 'Hear the aarti', accent: 'on the Ganga.',
    body: 'Evening lamps over the oldest living city. Walk the ghats in 360° and ask Safar when to take the boat.',
    video: 'https://videos.pexels.com/video-files/31033220/13263912_3840_2160_60fps.mp4',
    poster: IMG.varanasiGhats, tour: '/360?tour=varanasi', ask: '3 days in Varanasi by train' },
  { id: 'kerala', ghost: 'केरल', coords: '9.50° N · 76.34° E', place: 'Backwaters · Kerala',
    title: 'Slow down on', accent: 'the backwaters.',
    body: 'Houseboats, palm-lined canals and still water. Compare stays by season before you book a single night.',
    video: 'https://videos.pexels.com/video-files/38298494/16262226_3840_2160_60fps.mp4',
    poster: IMG.keralaHouseboat, tour: '/360?tour=kerala', ask: '5 days in Kerala under ₹30k' },
  { id: 'himalaya', ghost: 'हिमालय', coords: '34.15° N · 77.58° E', place: 'The high passes · Ladakh',
    title: 'Go higher than', accent: 'the clouds.',
    body: 'Check altitude, weather and the road before you commit to the climb, and know exactly what to pack.',
    video: 'https://videos.pexels.com/video-files/30152886/12929644_3840_2160_30fps.mp4',
    poster: IMG.himalayaSnow, tour: '/360?tour=ladakh', ask: 'Best time to visit Ladakh?' },
  { id: 'jaipur', ghost: 'जयपुर', coords: '26.92° N · 75.82° E', place: 'The Pink City · Jaipur',
    title: 'Get lost in', accent: 'the bazaars.',
    body: 'Forts above, markets below. Local tips, safe routes and what things should really cost.',
    video: 'https://videos.pexels.com/video-files/37056813/15698517_1920_1080_50fps.mp4',
    poster: IMG.hawaMahalNight, tour: '/360?tour=jaipur', ask: 'Jaipur food walk for 2 days' },
  { id: 'amritsar', ghost: 'अमृतसर', coords: '31.62° N · 74.88° E', place: 'Golden Temple · Amritsar',
    title: 'Share a meal', accent: 'at the langar.',
    body: 'Gold on still water and a kitchen that never closes. Say where you want to go; Safar finds the train.',
    image: IMG.goldenTemple, poster: IMG.goldenTemple, tour: '/360?mode=street&q=Golden%20Temple%20Amritsar', ask: 'Delhi to Amritsar by train' },
];

const wordIn = {
  hidden: { opacity: 0, y: '0.5em', filter: 'blur(8px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.8, ease: [0.22, 1, 0.36, 1] } },
};

const Hero = ({ onAsk, onVoice }) => {
  const ref = useRef(null);
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [sound, setSound] = useState(false);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const mediaY = useTransform(scrollYProgress, [0, 1], ['0%', '14%']);
  const contentY = useTransform(scrollYProgress, [0, 1], ['0%', '-12%']);
  const fade = useTransform(scrollYProgress, [0, 0.6], [1, 0]);
  const slide = SLIDES[active];

  useEffect(() => {
    const t = setTimeout(() => setActive((i) => (i + 1) % SLIDES.length), SLIDE_MS);
    return () => clearTimeout(t);
  }, [active]);
  useEffect(() => { setSound(isPlaying()); const off = onMusicChange(setSound); return () => { off(); pauseMusic(); }; }, []);
  // warm the next clip so the switch is instant
  useEffect(() => {
    const n = SLIDES[(active + 1) % SLIDES.length];
    if (!n.video) return undefined;
    const v = document.createElement('video');
    v.preload = 'auto'; v.muted = true; v.src = n.video;
    return () => { v.removeAttribute('src'); v.load(); };
  }, [active]);

  // like SafarX: the first click on a place brings the music in (unless the visitor switched it off)
  const go = (i) => { if (!isPlaying() && !switchedOff()) startMusic(); if (i !== active) setActive(i); };
  const toggleSound = () => (sound ? stopMusic() : startMusic());
  const submit = (e) => { e.preventDefault(); onAsk(q.trim() || slide.ask); };

  return (
    <section ref={ref} className="px-3 pt-3 sm:px-4 sm:pt-4" aria-label="Featured places across India">
      <div className="relative h-[calc(100svh-24px)] min-h-[680px] overflow-hidden rounded-[28px] bg-pine-950 sm:h-[calc(100svh-32px)] sm:rounded-[36px]">
        {/* footage: wipe in from the right, then a slow push-in */}
        <motion.div style={{ y: mediaY }} className="absolute inset-0">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={slide.id} className="absolute inset-0"
              initial={{ clipPath: 'inset(0 0 0 100%)' }} animate={{ clipPath: 'inset(0 0 0 0%)' }}
              exit={{ opacity: 0, transition: { duration: 0.9 } }} transition={{ duration: 1.25, ease: [0.76, 0, 0.24, 1] }}>
              <motion.div className="absolute inset-0" initial={{ scale: 1.08 }} animate={{ scale: 1 }}
                transition={{ duration: SLIDE_MS / 1000 + 2, ease: 'linear' }}>
                {slide.video && !reduce ? (
                  <video key={slide.video} src={slide.video} poster={slide.poster(1920)} autoPlay muted loop playsInline preload="auto"
                    className="h-full w-full object-cover [filter:saturate(1.2)_contrast(1.08)]" />
                ) : (
                  <img src={(slide.image || slide.poster)(3840)} alt="" className="h-full w-full object-cover" fetchpriority="high" />
                )}
              </motion.div>
            </motion.div>
          </AnimatePresence>
        </motion.div>

        {/* legibility */}
        <div className="absolute inset-0 bg-gradient-to-t from-pine-950/90 via-pine-950/25 to-pine-950/40" />
        <div className="absolute inset-0 bg-gradient-to-r from-pine-950/70 via-pine-950/10 to-transparent" />

        {/* the place's name in Devanagari, outlined, behind everything */}
        <AnimatePresence mode="wait">
          <motion.span key={`g-${slide.id}`} aria-hidden="true"
            initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }}
            transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute right-[-2%] top-[14%] select-none text-[clamp(6rem,20vw,19rem)] font-semibold leading-none text-transparent"
            style={{ WebkitTextStroke: '1.5px rgba(215,238,78,0.30)' }}>
            {slide.ghost}
          </motion.span>
        </AnimatePresence>

        {/* sound */}
        <button onClick={toggleSound} aria-pressed={sound} aria-label={sound ? 'Pause the music' : 'Play the music'}
          title={sound ? 'Music on' : 'Music off'}
          className={`absolute right-5 top-[104px] z-20 grid h-11 w-11 place-items-center rounded-full border backdrop-blur-xl transition sm:right-8 sm:top-[118px] ${
            sound ? 'border-zest-400/60 bg-zest-400 text-pine-950' : 'border-white/20 bg-pine-950/50 text-white/80 hover:text-white'}`}>
          {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
          {sound && <span className="absolute inset-0 animate-ping rounded-full border border-zest-300/60" />}
        </button>

        {/* editorial stack */}
        <motion.div style={{ y: contentY, opacity: fade }} className="relative z-10 flex h-full flex-col justify-end p-6 pb-28 sm:p-10 sm:pb-32 lg:p-14 lg:pb-14">
          <AnimatePresence mode="wait">
            <motion.div key={slide.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}
              className="max-w-[720px]">
              <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }}
                className="mb-5 flex flex-wrap items-center gap-3 text-[12px] font-medium text-white/70">
                <span className="h-1.5 w-1.5 rounded-full bg-zest-400" />
                <span className="tabular-nums tracking-[0.12em] text-zest-300">{slide.coords}</span>
                <span className="hidden h-px w-10 bg-white/30 sm:block" />
                <span>{slide.place}</span>
              </motion.p>
              <motion.h1 initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.08, delayChildren: 0.25 } } }}
                className="font-heading text-[44px] font-light leading-[1] tracking-[-0.045em] text-white sm:text-[64px] lg:text-[82px]">
                {slide.title.split(' ').map((w, i) => <motion.span key={i} variants={wordIn} className="mr-[0.24em] inline-block">{w}</motion.span>)}
                <br />
                {slide.accent.split(' ').map((w, i) => <motion.span key={`a${i}`} variants={wordIn} className="mr-[0.24em] inline-block font-normal text-zest-300">{w}</motion.span>)}
              </motion.h1>
              <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.6 }}
                className="mt-5 max-w-[500px] text-[15.5px] leading-[1.6] text-white/80">
                {slide.body}
              </motion.p>
            </motion.div>
          </AnimatePresence>

          <motion.form onSubmit={submit} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.45, ease: EASE }}
            className="frost mt-7 flex w-full max-w-[540px] items-center gap-1.5 rounded-full p-1.5">
            <Search size={16} className="ml-3 shrink-0 text-white/70" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Try “${slide.ask}”`} aria-label="Ask Safar"
              className="min-w-0 flex-1 bg-transparent px-1 py-2 text-[14.5px] text-white outline-none placeholder:text-white/60" />
            <button type="button" onClick={onVoice} title="Talk instead" aria-label="Talk instead"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white transition-colors hover:bg-white/15">
              <Mic size={16} strokeWidth={1.75} />
            </button>
            <button type="submit" className="group btn-zest shrink-0 py-1 pl-4 pr-1 text-[13.5px] font-medium">
              Plan it <span className="arrow-dot h-8 w-8"><ArrowUpRight size={15} strokeWidth={1.75} /></span>
            </button>
          </motion.form>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => navigate(slide.tour)}
              className="flex items-center gap-1.5 rounded-full border border-white/25 bg-white/[0.06] px-4 py-2 text-[13px] text-white/90 backdrop-blur-md transition-colors hover:border-white/50 hover:text-white">
              <Rotate3d size={14} /> Preview in 360°
            </button>
            <button onClick={() => navigate('/plan-trip')}
              className="hidden items-center gap-1.5 rounded-full border border-white/25 bg-white/[0.06] px-4 py-2 text-[13px] text-white/90 backdrop-blur-md transition-colors hover:border-white/50 hover:text-white sm:flex">
              <CalendarDays size={14} /> Plan a trip step by step
            </button>
          </div>
        </motion.div>

        {/* chapter rail */}
        <div className="absolute bottom-6 right-5 z-20 sm:bottom-8 sm:right-8 lg:bottom-14 lg:right-14">
          <div className="hidden items-end gap-2.5 md:flex">
            {SLIDES.map((s, i) => (
              <button key={s.id} onClick={() => go(i)} aria-label={`Show ${s.place}`} aria-current={i === active ? 'true' : undefined}
                className={`relative overflow-hidden rounded-xl border transition-all duration-500 ${
                  i === active ? 'h-16 w-24 border-zest-400/80 shadow-[0_0_24px_-4px_rgba(215,238,78,0.55)]' : 'h-12 w-16 border-white/20 opacity-60 hover:opacity-95'}`}>
                <img src={s.poster(240)} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
                <span className="absolute inset-0 bg-gradient-to-t from-pine-950/80 to-transparent" />
                <span className={`absolute bottom-1 left-1.5 tabular-nums text-[9px] ${i === active ? 'text-zest-300' : 'text-white/75'}`}>{String(i + 1).padStart(2, '0')}</span>
                {i === active && (
                  <motion.span key={`bar${active}`} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: SLIDE_MS / 1000, ease: 'linear' }}
                    className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-zest-400" />
                )}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 md:hidden">
            {SLIDES.map((s, i) => (
              <button key={s.id} onClick={() => go(i)} aria-label={`Show ${s.place}`} className="relative h-[3px] w-7 overflow-hidden rounded-full bg-white/25">
                {i === active && <motion.span key={`m${active}`} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: SLIDE_MS / 1000, ease: 'linear' }} className="absolute inset-0 origin-left bg-zest-400" />}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

/* ─── Statement: words light up as you scroll ──────────────────────────────── */
const STATEMENT = 'Safar is a travel guide you can talk to. Ask to see a place and she opens it around you, tells you when to go and what to pack, then finds the cheapest train, bus or stay.';

const LitWord = ({ word, progress, range }) => {
  const opacity = useTransform(progress, range, [0.14, 1]);
  return <motion.span style={{ opacity }} className="mr-[0.24em] inline-block">{word}</motion.span>;
};

const STATS = [
  { k: '36', v: 'states & union territories' },
  { k: '360°', v: 'views, free to explore' },
  { k: '3', v: 'ways to talk: हिंदी, Hinglish, English' },
  { k: '₹0', v: 'to start planning' },
];

const Statement = () => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.5'] });
  const words = STATEMENT.split(' ');
  return (
    <section className="px-5 pb-24 pt-28 sm:px-8 md:pb-32 md:pt-40">
      <div className="mx-auto max-w-[1180px]">
        <Eyebrow>What Safar does</Eyebrow>
        <p ref={ref} className="max-w-[1000px] font-heading text-[28px] font-light leading-[1.18] tracking-[-0.035em] text-pine-900 md:text-[46px]">
          {words.map((w, i) => (
            <LitWord key={i} word={w} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]} />
          ))}
        </p>

        <div className="mt-16 grid grid-cols-2 border-t border-pine-900/10 md:mt-24 md:grid-cols-4">
          {STATS.map((s, i) => (
            <Reveal key={s.k} delay={i * 0.06}
              className={`border-pine-900/10 py-7 pr-4 ${i % 2 === 1 ? 'border-l pl-5 md:pl-8' : ''} ${i === 2 ? 'md:border-l md:pl-8' : ''} ${i >= 2 ? 'border-t md:border-t-0' : ''}`}>
              <div className="font-heading text-[40px] font-extralight leading-none tracking-[-0.05em] text-pine-900 md:text-[56px]">{s.k}</div>
              <div className="mt-3 max-w-[180px] text-[13px] leading-snug text-pine-500">{s.v}</div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ─── Live 360° guide: pinned while the frame opens up and the view pans ─────── */
const NARRATION = 'Aap Dashashwamedh Ghat par khade hain. Thoda right dekhiye — wahan shaam ko Ganga Aarti hoti hai. Boat ride subah 6 baje sabse sundar lagti hai…';
const COMMANDS = ['“Thoda left dikhao”', '“Is ghat ke baare mein batao”', '“Yahan se station kitna door hai?”'];

const GuideShowcase = ({ onStart }) => {
  const ref = useRef(null);
  const [talking, setTalking] = useState(false);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const scale = useTransform(scrollYProgress, [0, 0.45], [0.84, 1]);
  const radius = useTransform(scrollYProgress, [0, 0.45], [44, 28]);
  const panX = useTransform(scrollYProgress, [0, 1], ['0%', '-22%']);
  const textY = useTransform(scrollYProgress, [0, 0.5], [60, 0]);
  const textOpacity = useTransform(scrollYProgress, [0.05, 0.35], [0, 1]);
  useMotionValueEvent(scrollYProgress, 'change', (v) => { if (v > 0.25) setTalking(true); });
  const typed = useTyping(NARRATION, talking);

  return (
    <section id="guide" ref={ref} className="relative h-[210vh]">
      <div className="sticky top-0 flex h-screen items-center px-3 sm:px-4">
        <motion.div style={{ scale, borderRadius: radius }}
          className="relative mx-auto h-[calc(100vh-24px)] w-full overflow-hidden bg-pine-900 sm:h-[calc(100vh-32px)]">
          <motion.img style={{ x: panX }} src={IMG.varanasiGhats(3008)} alt="The ghats of Varanasi seen from the Ganga at first light"
            className="absolute inset-y-0 left-0 h-full w-[130%] max-w-none object-cover" loading="lazy" />
          <div className="absolute inset-0 bg-gradient-to-t from-pine-950/80 via-pine-950/10 to-pine-950/40" />

          <div className="frost absolute left-5 top-24 flex items-center gap-2 rounded-full py-1.5 pl-2 pr-4 text-white sm:left-10 sm:top-28">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15"><MapPin size={13} /></span>
            <span className="text-[12.5px] font-medium">Ghats of Varanasi · from the Ganga</span>
          </div>
          <a href={CREDITS.varanasiGhats.href} target="_blank" rel="noreferrer"
            className="absolute right-5 top-[calc(6rem+40px)] hidden text-[10.5px] text-white/55 hover:text-white sm:right-10 md:block">
            {CREDITS.varanasiGhats.text}
          </a>
          <div className="frost absolute right-5 top-24 hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] text-white/85 sm:right-10 sm:top-28 md:flex">
            <ScanEye size={13} /> Drag to look around
          </div>

          <div className="absolute inset-x-5 bottom-6 grid items-end gap-6 sm:inset-x-10 sm:bottom-10 lg:grid-cols-[1fr_420px]">
            <motion.div style={{ y: textY, opacity: textOpacity }}>
              <Eyebrow light>Live 360° guide</Eyebrow>
              <H2 light className="max-w-[640px]">Say “Varanasi dikhao”. Look around while she talks.</H2>
              <div className="mt-6 hidden flex-wrap gap-2 sm:flex">
                {COMMANDS.map((c) => (
                  <span key={c} className="rounded-full border border-white/25 bg-white/[0.07] px-3 py-1.5 text-[12.5px] text-white/85 backdrop-blur-md">{c}</span>
                ))}
              </div>
              <button onClick={onStart} className="group btn-zest mt-7 py-1.5 pl-5 pr-1.5 text-[14px] font-medium">
                Start a live tour <span className="arrow-dot h-9 w-9"><ArrowUpRight size={16} strokeWidth={1.75} /></span>
              </button>
            </motion.div>

            <div className="frost-dark rounded-[24px] p-5 text-white">
              <div className="mb-2 flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.18em] text-zest-300">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inset-0 animate-ping rounded-full bg-zest-400/70" />
                  <span className="relative h-2 w-2 rounded-full bg-zest-400" />
                </span>
                Safar is speaking
              </div>
              <p className="min-h-[66px] text-[14px] leading-[1.6] text-white/90">
                {typed}
                <span className="ml-0.5 inline-block h-3.5 w-px translate-y-[2px] animate-pulse bg-white" />
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

/* ─── Destinations: a rail that slides sideways while you scroll down ─────────── */
const DestinationsRail = ({ onPick }) => {
  const sectionRef = useRef(null);
  const trackRef = useRef(null);
  const [dist, setDist] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      if (trackRef.current) setDist(Math.max(0, trackRef.current.scrollWidth - window.innerWidth));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (trackRef.current) ro.observe(trackRef.current);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, []);

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] });
  const x = useTransform(scrollYProgress, [0, 1], [0, -dist]);
  const bar = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);

  return (
    <section id="destinations" ref={sectionRef} style={{ height: `calc(100vh + ${dist}px)` }} className="relative mt-24 md:mt-32">
      <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden">
        <div className="mx-auto mb-10 flex w-full max-w-[1180px] flex-col justify-between gap-5 px-5 sm:px-8 md:flex-row md:items-end">
          <div>
            <Eyebrow>Destinations</Eyebrow>
            <H2 className="max-w-[560px]">Pick a place. Safar takes you there.</H2>
          </div>
          <div className="w-full max-w-[260px]">
            <p className="text-[13.5px] leading-relaxed text-pine-500">Tap a card to open its live guided view.</p>
            <div className="mt-4 h-px w-full bg-pine-900/10">
              <motion.div style={{ width: bar }} className="h-px bg-pine-900" />
            </div>
          </div>
        </div>

        <motion.div ref={trackRef} style={{ x }}
          className="flex w-max gap-5 pl-5 pr-10 sm:pl-8 md:pl-[max(32px,calc((100vw-1180px)/2+32px))]">
          {DESTINATIONS.map((d, i) => (
            <button key={d.name} onClick={() => onPick(d.name)} className="group relative block w-[78vw] shrink-0 text-left sm:w-[360px]">
              <div className="relative h-[54vh] max-h-[500px] min-h-[380px] overflow-hidden rounded-[30px] bg-pine-800">
                <img src={d.img(900)} alt={`${d.name}, ${d.state}`} loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-[1.06]" />
                <div className="absolute inset-0 bg-gradient-to-t from-pine-950/75 via-transparent to-transparent" />
                <span className="frost absolute left-4 top-4 rounded-full px-3 py-1 text-[12px] font-normal text-white">{d.tag}</span>
                <span className="absolute right-4 top-4 font-heading text-[13px] font-light tabular-nums text-white/80">{String(i + 1).padStart(2, '0')}</span>
                {d.credit && (
                  <span className="absolute right-4 top-10 max-w-[60%] truncate text-right text-[9.5px] text-white/60">{d.credit.text}</span>
                )}
                <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3 rounded-[22px] bg-white p-4">
                  <div className="min-w-0">
                    <div className="font-heading text-[25px] font-medium leading-[1.05] tracking-[-0.045em] text-pine-950">{d.name}</div>
                    <div className="mt-1 flex items-center gap-1 text-[12.5px] font-light text-pine-500"><MapPin size={12} strokeWidth={1.5} /> {d.state}</div>
                    <p className="mt-2.5 line-clamp-2 text-[14px] font-light leading-[1.55] tracking-[-0.01em] text-pine-700">{d.line}</p>
                  </div>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-zest-400 text-pine-900 transition-transform duration-300 group-hover:-rotate-45">
                    <ArrowRight size={16} strokeWidth={1.75} />
                  </span>
                </div>
              </div>
            </button>
          ))}
        </motion.div>
      </div>
    </section>
  );
};

/* ─── Voice ───────────────────────────────────────────────────────────────── */
const CHAT = [
  { role: 'user', text: 'Mujhe Kalpa dekhna hai.' },
  { role: 'agent', text: 'Arre wah, Kalpa! Kinnaur mein hai — saamne Kinnaur Kailash ki choti dikh rahi hai. Akele ja rahe ho ya group mein?' },
  { role: 'user', text: 'Group mein, Delhi se.' },
  { role: 'agent', text: 'Sabse sasta: Delhi se Shimla ki overnight bus, phir HRTC se Reckong Peo. Abhi dikhati hoon…' },
];

const VoiceSection = ({ onStart }) => (
  <section id="voice" className="px-3 py-24 sm:px-4 md:py-32">
    <div className="relative mx-auto max-w-[1400px] overflow-hidden rounded-[28px] bg-pine-900 px-6 py-16 text-white sm:rounded-[36px] sm:px-12 md:py-24 lg:px-20">
      <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-zest-400/10 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-52 -left-24 h-[460px] w-[460px] rounded-full bg-pine-500/30 blur-[120px]" />

      <div className="relative grid items-center gap-14 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <Reveal><Eyebrow light>Voice-first</Eyebrow></Reveal>
          <Reveal><H2 light>Talk the way you talk to a friend.</H2></Reveal>
          <Reveal delay={0.1}>
            <p className="mt-6 max-w-[460px] text-[15.5px] leading-[1.7] text-white/65">
              Switch languages mid-sentence, change your mind, cut her off. Safar answers out loud and keeps your
              budget, group size and dates in mind the whole way.
            </p>
          </Reveal>
          <Reveal delay={0.15}>
            <div className="mt-8 flex flex-wrap gap-2">
              {['Hindi', 'Hinglish', 'English', 'தமிழ்', 'বাংলা', 'मराठी', 'ગુજરાતી', 'ಕನ್ನಡ'].map((l) => (
                <span key={l} className="rounded-full border border-white/15 px-3 py-1 text-[12.5px] text-white/70">{l}</span>
              ))}
            </div>
          </Reveal>
          <Reveal delay={0.2}>
            <ZestButton onClick={onStart} className="mt-9">Talk to Safar</ZestButton>
          </Reveal>
        </div>

        <div className="rounded-[28px] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm md:p-7">
          <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4">
            <div className="flex items-center gap-2.5 text-[13px] text-white/80">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-zest-400 text-pine-900"><Mic size={14} /></span>
              Live conversation
            </div>
            <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[11.5px] text-white/60">Hinglish</span>
          </div>
          <div className="space-y-3">
            {CHAT.map((m, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }}
                transition={{ delay: 0.15 + i * 0.35, duration: 0.5, ease: EASE }}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`max-w-[85%] rounded-[20px] px-4 py-2.5 text-[14px] leading-relaxed ${
                  m.role === 'user' ? 'rounded-br-md bg-zest-400 text-pine-900' : 'rounded-bl-md bg-white/[0.08] text-white/85'
                }`}>
                  {m.text}
                </div>
              </motion.div>
            ))}
          </div>
          <motion.div
            initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            transition={{ delay: 1.6, duration: 0.5, ease: EASE }}
            className="mt-5 grid grid-cols-3 gap-2"
          >
            {[
              { icon: Train, k: 'Bus · Delhi → Shimla', v: '~₹900' },
              { icon: Building2, k: 'Homestay / night', v: '~₹1,200' },
              { icon: CloudSun, k: 'Kalpa now', v: '−2° to 9°' },
            ].map((c) => (
              <div key={c.k} className="rounded-[18px] border border-white/10 p-3">
                <c.icon size={14} className="mb-2 text-zest-300" strokeWidth={1.75} />
                <div className="text-[11px] leading-tight text-white/50">{c.k}</div>
                <div className="mt-1 font-heading text-[17px] font-light tracking-[-0.02em]">{c.v}</div>
              </div>
            ))}
          </motion.div>
          <p className="mt-3 text-[11px] text-white/35">Illustrative example. Live answers use real weather, routes and listings.</p>
        </div>
      </div>
    </div>
  </section>
);

/* ─── Everything else: a bento of what she can do ─────────────────────────── */
const SMALL = [
  { icon: Train, title: 'Trains, live', body: 'Search trains, check seats and fares, follow a train live, read your PNR.' },
  { icon: Building2, title: 'Stays', body: 'Hostels, homestays and hotels, split for solo or group.' },
  { icon: Wallet, title: 'Budget split', body: 'Every rupee across travel, stay, food and fun.' },
  { icon: CloudSun, title: 'Season & packing', body: 'Is now a good time, and what to carry for it.' },
  { icon: ShieldCheck, title: 'Safety & SOS', body: 'One tap to 112, nearest police and hospitals, live location.' },
  { icon: Lock, title: 'Document vault', body: 'Tickets and IDs, encrypted on your phone, offline.' },
];

const Features = ({ onChat }) => (
  <section id="features" className="px-5 pb-24 sm:px-8 md:pb-32">
    <div className="mx-auto max-w-[1180px]">
      <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <Reveal><Eyebrow>Everything in one place</Eyebrow></Reveal>
          <Reveal><H2 className="max-w-[620px]">A full travel desk that speaks your language.</H2></Reveal>
        </div>
        <Reveal delay={0.1}>
          <button onClick={onChat} className="group inline-flex items-center gap-2 text-[14px] text-pine-700 transition-colors hover:text-pine-900">
            Open the chat planner
            <span className="grid h-9 w-9 place-items-center rounded-full border border-pine-900/15 transition-transform duration-300 group-hover:-rotate-45">
              <ArrowRight size={15} strokeWidth={1.75} />
            </span>
          </button>
        </Reveal>
      </div>

      <div className="grid gap-4 md:grid-cols-4 md:grid-rows-[repeat(3,minmax(200px,auto))]">
        <Reveal className="h-full md:col-span-2 md:row-span-2">
          <ImageTile img={IMG.goldenTemple(1400)} alt="The Golden Temple, Amritsar" icon={Landmark}
            title="Local culture & food" body="Festivals in your travel month, what locals eat, the dance and craft of each state." tall />
        </Reveal>
        {/* right of the big tile: a 2 × 2; then two more beside the wide tile */}
        {SMALL.map((f, i) => (
          <Reveal key={f.title} delay={0.05 + (i % 2) * 0.05} className="h-full"><TextTile {...f} /></Reveal>
        ))}
        <Reveal className="h-full md:col-span-2">
          <ImageTile img={IMG.jaipurStreet(1400)} alt="A street in Jaipur" icon={Car}
            title="Maps, buses & cabs" body="A live map of where you are, the bus that goes there, and a cab with pickup filled in." />
        </Reveal>
      </div>
    </div>
  </section>
);

const TextTile = ({ icon: Icon, title, body }) => (
  <div className="flex h-full min-h-[200px] flex-col justify-between rounded-[28px] border border-white/90 bg-meadow-50/70 p-6 transition-colors duration-300 hover:bg-white">
    <span className="grid h-11 w-11 place-items-center rounded-full border border-pine-900/10 text-pine-700">
      <Icon size={18} strokeWidth={1.5} />
    </span>
    <div className="mt-8">
      <div className="font-heading text-[19px] font-normal tracking-[-0.02em] text-pine-900">{title}</div>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-pine-500">{body}</p>
    </div>
  </div>
);

const ImageTile = ({ img, alt, icon: Icon, title, body, tall = false }) => (
  <div className={`group relative h-full overflow-hidden rounded-[28px] bg-pine-800 ${tall ? 'min-h-[420px]' : 'min-h-[220px]'}`}>
    <img src={img} alt={alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-[1.05]" />
    <div className="absolute inset-0 bg-gradient-to-t from-pine-950/80 via-pine-950/10 to-transparent" />
    <span className="frost absolute left-5 top-5 grid h-11 w-11 place-items-center rounded-full text-white"><Icon size={18} strokeWidth={1.5} /></span>
    <div className="absolute inset-x-6 bottom-6 text-white">
      <div className={`font-heading font-light tracking-[-0.03em] ${tall ? 'text-[30px] md:text-[36px]' : 'text-[24px]'}`}>{title}</div>
      <p className="mt-2 max-w-[420px] text-[13.5px] leading-relaxed text-white/75">{body}</p>
    </div>
  </div>
);

/* ─── How it works ────────────────────────────────────────────────────────── */
const STEPS = [
  { n: '01', icon: MessageSquare, title: 'Tell Safar the idea', body: '“Weekend from Bangalore under ₹10k” is enough. She asks the follow-ups that matter.' },
  { n: '02', icon: ScanEye, title: 'Look before you leap', body: 'Walk around the place in 360° while she explains the season, food and hidden spots.' },
  { n: '03', icon: Route, title: 'Leave with a plan', body: 'Cheapest routes, stays for your group, a day-by-day plan as a PDF, links that work.' },
];

const HowItWorks = () => (
  <section id="how" className="px-5 pb-24 sm:px-8 md:pb-32">
    <div className="mx-auto max-w-[1180px]">
      <div className="mb-14 max-w-xl">
        <Reveal><Eyebrow>How it works</Eyebrow></Reveal>
        <Reveal><H2>Three steps, one conversation.</H2></Reveal>
      </div>
      <div className="grid gap-10 md:grid-cols-3 md:gap-8">
        {STEPS.map((s, i) => (
          <Reveal key={s.n} delay={i * 0.08}>
            <div className="border-t border-pine-900/15 pt-6">
              <div className="flex items-center justify-between">
                <span className="font-heading text-[56px] font-extralight leading-none tracking-[-0.06em] text-pine-900/25">{s.n}</span>
                <s.icon size={20} strokeWidth={1.5} className="text-pine-600" />
              </div>
              <div className="mt-8 font-heading text-[21px] font-normal tracking-[-0.025em] text-pine-900">{s.title}</div>
              <p className="mt-2 max-w-[320px] text-[14px] leading-relaxed text-pine-500">{s.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </div>
  </section>
);

/* ─── Final call: the photo frame again, a question in Hindi ───────────────── */
const FinalCTA = ({ onChat, onVoice }) => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['-10%', '10%']);
  return (
    <section ref={ref} className="px-3 pb-3 sm:px-4 sm:pb-4">
      <div className="relative overflow-hidden rounded-[28px] bg-pine-900 sm:rounded-[36px]">
        <motion.img style={{ y }} src={IMG.keralaBackwater(2200)} alt="Backwaters of Kerala"
          className="absolute inset-0 h-[120%] w-full object-cover" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-b from-pine-950/30 via-pine-950/40 to-pine-950/80" />
        <div className="relative flex min-h-[78vh] flex-col items-center justify-center px-6 py-24 text-center text-white">
          <Reveal><Eyebrow light>Free to start</Eyebrow></Reveal>
          <Reveal>
            <h2 className="font-heading text-[56px] font-extralight leading-[0.95] tracking-[-0.06em] sm:text-[96px] lg:text-[128px]">
              Kahan chalein?
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mx-auto mt-6 max-w-[440px] text-[15px] leading-relaxed text-white/75">
              Every 360° view is free. Talk or type — whichever is easier.
            </p>
          </Reveal>
          <Reveal delay={0.15}>
            <div className="mt-10 flex flex-col items-center gap-3 sm:flex-row">
              <ZestButton onClick={onVoice}>Talk live</ZestButton>
              <button onClick={onChat} className="btn-ghost-light px-6 py-3 text-[14px]">
                <MessageSquare size={15} strokeWidth={1.75} /> Open chat planner
              </button>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
};

/* ─── Footer ──────────────────────────────────────────────────────────────── */
const Footer = () => (
  <footer className="px-5 pb-8 pt-20 sm:px-8">
    <div className="mx-auto max-w-[1180px]">
      <div className="grid gap-10 md:grid-cols-[2fr_1fr_1fr]">
        <div>
          <Logo size={30} />
          <p className="mt-5 max-w-sm text-[14px] leading-relaxed text-pine-500">
            A voice travel guide built for India — see a place, plan it and book it, all in one conversation.
          </p>
          <div className="mt-5 flex items-center gap-2 text-[12.5px] text-pine-500">
            <Languages size={14} strokeWidth={1.5} /> हिंदी · Hinglish · English
          </div>
        </div>
        <div>
          <div className="mb-4 text-[11.5px] font-medium uppercase tracking-[0.18em] text-pine-900">Explore</div>
          <ul className="space-y-2.5 text-[14px] text-pine-500">
            {NAV.map((n) => <li key={n.href}><a href={n.href} className="transition-colors hover:text-pine-900">{n.label}</a></li>)}
          </ul>
        </div>
        <div>
          <div className="mb-4 text-[11.5px] font-medium uppercase tracking-[0.18em] text-pine-900">Account</div>
          <ul className="space-y-2.5 text-[14px] text-pine-500">
            <li><Link to="/auth?mode=login" className="transition-colors hover:text-pine-900">Log in</Link></li>
            <li><Link to="/auth?mode=signup" className="transition-colors hover:text-pine-900">Sign up</Link></li>
            <li><Link to="/chat" className="transition-colors hover:text-pine-900">Chat planner</Link></li>
            <li><Link to="/voice" className="transition-colors hover:text-pine-900">Talk live</Link></li>
          </ul>
        </div>
      </div>

      <div aria-hidden="true" className="mt-16 select-none overflow-hidden font-heading text-[22vw] font-extralight leading-[0.78] tracking-[-0.08em] text-pine-900/[0.07] md:text-[17vw] lg:text-[200px]">
        Safar
      </div>

      <div className="mt-6 flex flex-col items-center justify-between gap-2 border-t border-pine-900/10 pt-6 text-[12px] text-pine-400 md:flex-row">
        <span>© {new Date().getFullYear()} Safar</span>
        <span>Photos via Unsplash · Map data © OpenStreetMap contributors · Place data Wikipedia & Wikidata</span>
      </div>
    </div>
  </footer>
);
