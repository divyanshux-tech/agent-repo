import React, { useEffect, useRef, useState } from 'react';
import {
  motion, AnimatePresence, useScroll, useTransform, useSpring, useMotionValueEvent,
} from 'framer-motion';
import { useNavigate, Link } from 'react-router-dom';
import { useSmartAuth } from '../components/auth/AuthProvider';
import {
  Plane, Train, Building2, Mic, Sparkles, MapPin, Compass, Languages, Wallet, FileDown,
  CloudSun, ArrowRight, ArrowUpRight, Headphones, Rotate3d, Volume2, Route, Landmark, Menu, X,
  ScanEye, Globe2,
} from 'lucide-react';
import { Logo } from '../components/brand/Logo';
import { IMG, DESTINATIONS } from '../components/brand/media';
import { IndiaSkyline, FlightPath } from '../components/brand/IndiaSkyline';
import { Reveal, SplitWords, TiltCard, Magnetic, VoiceBars, StarField } from '../components/fx/Motion';

/* ─────────────────────────────────────────────────────────────────────────── */
const HERO_SLIDES = [
  { img: IMG.tajReflection(2000),   name: 'Taj Mahal',     place: 'Agra, Uttar Pradesh' },
  { img: IMG.hawaMahalNight(2000),  name: 'Hawa Mahal',    place: 'Jaipur, Rajasthan' },
  { img: IMG.keralaHouseboat(2000), name: 'Backwaters',    place: 'Alleppey, Kerala' },
  { img: IMG.ladakhRoad(2000),      name: 'Road to Leh',   place: 'Ladakh' },
  { img: IMG.varanasiGhats(2000),   name: 'Dashashwamedh', place: 'Varanasi, Uttar Pradesh' },
  { img: IMG.goldenTemple(2000),    name: 'Harmandir Sahib', place: 'Amritsar, Punjab' },
];

const PROMPTS = [
  'Plan 5 days in Kerala under ₹30k…',
  'Mujhe Taj Mahal 360° mein dikhao…',
  'Delhi se Leh ki sasti flight?',
  'Best time to visit Jaisalmer?',
  'Jaipur mein heritage hotel under ₹4,000…',
];

const NAV = [
  { href: '#guide', label: 'Live 360° Guide' },
  { href: '#voice', label: 'Voice Agent' },
  { href: '#destinations', label: 'Destinations' },
  { href: '#how', label: 'How it works' },
];

/* Typewriter that cycles through prompts */
function useCyclingTypewriter(lines, typeSpeed = 45, hold = 1800) {
  const [text, setText] = useState('');
  const [i, setI] = useState(0);
  useEffect(() => {
    let n = 0;
    let deleting = false;
    let t;
    const line = lines[i % lines.length];
    const tick = () => {
      if (!deleting) {
        n += 1;
        setText(line.slice(0, n));
        if (n >= line.length) { deleting = true; t = setTimeout(tick, hold); return; }
        t = setTimeout(tick, typeSpeed);
      } else {
        n -= 2;
        setText(line.slice(0, Math.max(0, n)));
        if (n <= 0) { setI((v) => v + 1); return; }
        t = setTimeout(tick, 18);
      }
    };
    t = setTimeout(tick, 400);
    return () => clearTimeout(t);
  }, [i, lines, typeSpeed, hold]);
  return text;
}

/* ═══════════════════════════════════════════════════════════════════════════ */
export const LandingPage = () => {
  const navigate = useNavigate();
  const { user } = useSmartAuth();

  // Redirect to chat if already authenticated
  React.useEffect(() => {
    if (user && !user.id.startsWith("mock_")) {
      navigate('/chat');
    }
  }, [user, navigate]);

  const handleFreeTier = () => {
    navigate('/chat');
  };

  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });

  return (
    <div className="relative min-h-screen bg-sand-100 font-sans text-ink-900">
      {/* Scroll progress */}
      <motion.div
        className="fixed left-0 right-0 top-0 z-[60] h-[3px] origin-left bg-saffron-gradient"
        style={{ scaleX: progress }}
      />
      <NavBar onStart={handleFreeTier} />
      <Hero onStart={handleFreeTier} />
      <DestinationMarquee />
      <LiveGuideSection onStart={handleFreeTier} />
      <VoiceSection onStart={handleFreeTier} />
      <JourneySection />
      <DestinationsSection onStart={handleFreeTier} />
      <HowItWorks />
      <CapabilitiesSection />
      <FinalCTA onStart={handleFreeTier} />
      <Footer />
    </div>
  );
};

/* ─── Navigation ──────────────────────────────────────────────────────────── */
const NavBar = ({ onStart }) => {
  const { scrollY } = useScroll();
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  useMotionValueEvent(scrollY, 'change', (v) => setSolid(v > 40));

  return (
    <motion.header
      initial={{ y: -40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
      className="fixed inset-x-0 top-0 z-50 px-4 pt-4 md:px-8"
    >
      <div
        className={`mx-auto flex max-w-7xl items-center justify-between rounded-2xl px-4 py-3 transition-all duration-500 md:px-6 ${
          solid ? 'glass-dark shadow-lift' : 'bg-transparent'
        }`}
      >
        <Link to="/" aria-label="NuraTravel home"><Logo dark /></Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <a key={n.href} href={n.href}
              className="group relative rounded-full px-4 py-2 text-[14px] font-medium text-white/75 transition-colors hover:text-white">
              {n.label}
              <span className="absolute inset-x-4 -bottom-0.5 h-px origin-left scale-x-0 bg-gradient-to-r from-marigold-500 to-rani-500 transition-transform duration-300 group-hover:scale-x-100" />
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link to="/auth?mode=login" className="rounded-full px-4 py-2 text-[14px] font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white">
            Log in
          </Link>
          <Magnetic strength={0.25}>
            <button onClick={onStart} className="btn-sunrise px-5 py-2.5 text-[14px]">
              <Sparkles size={15} /> Start planning
            </button>
          </Magnetic>
        </div>

        <button onClick={() => setOpen((v) => !v)} className="rounded-xl p-2 text-white md:hidden" aria-label="Menu">
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            className="glass-dark mx-auto mt-2 flex max-w-7xl flex-col gap-1 rounded-2xl p-3 md:hidden"
          >
            {NAV.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setOpen(false)} className="rounded-xl px-4 py-3 text-white/85 hover:bg-white/10">
                {n.label}
              </a>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Link to="/auth?mode=login" className="rounded-xl border border-white/15 px-4 py-3 text-center text-white">Log in</Link>
              <button onClick={onStart} className="btn-sunrise rounded-xl px-4 py-3">Start</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
};

/* ─── Hero ────────────────────────────────────────────────────────────────── */
const Hero = ({ onStart }) => {
  const ref = useRef(null);
  const [slide, setSlide] = useState(0);
  const typed = useCyclingTypewriter(PROMPTS);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '25%']);
  const contentY = useTransform(scrollYProgress, [0, 1], ['0%', '40%']);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  const farY = useTransform(scrollYProgress, [0, 1], [0, 60]);
  const midY = useTransform(scrollYProgress, [0, 1], [0, 30]);

  useEffect(() => {
    const t = setInterval(() => setSlide((s) => (s + 1) % HERO_SLIDES.length), 6500);
    return () => clearInterval(t);
  }, []);

  const current = HERO_SLIDES[slide];

  return (
    <section ref={ref} className="grain relative h-[100svh] min-h-[720px] overflow-hidden bg-ink-950">
      {/* Cross-fading Ken Burns slideshow */}
      <motion.div style={{ y: bgY }} className="absolute inset-0">
        {HERO_SLIDES.map((s, i) => (
          <motion.div
            key={s.name}
            className="absolute inset-0"
            initial={false}
            animate={{ opacity: i === slide ? 1 : 0 }}
            transition={{ duration: 1.6, ease: 'easeInOut' }}
          >
            <img
              src={s.img}
              alt=""
              className={`h-full w-full object-cover ${i === slide ? 'animate-ken-burns' : ''}`}
              loading={i === 0 ? 'eager' : 'lazy'}
            />
          </motion.div>
        ))}
        <div className="absolute inset-0 bg-gradient-to-b from-ink-950/80 via-ink-950/35 to-ink-950" />
        <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_20%_40%,rgba(5,8,26,0.65),transparent)]" />
      </motion.div>

      <FlightPath className="pointer-events-none absolute inset-x-0 top-[18%] h-[38%] w-full opacity-70" duration={12} />

      {/* Content */}
      <motion.div style={{ y: contentY, opacity: contentOpacity }} className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-center px-6 pt-20 md:px-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.8 }}
          className="mb-6 inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 py-1.5 pl-1.5 pr-4 text-[12px] font-medium text-white/90 backdrop-blur-md"
        >
          <span className="relative flex items-center gap-1.5 rounded-full bg-peacock-500/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-950">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ink-950/60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-ink-950" />
            </span>
            Live
          </span>
          Free 360° tours with a voice guide — in Hindi, Hinglish & English
        </motion.div>

        <h1 className="max-w-4xl font-display text-[44px] font-light leading-[1.02] tracking-tight text-white sm:text-[64px] lg:text-[88px]">
          <SplitWords text="Discover India," delay={0.3} />
          <br />
          <span className="italic">
            <SplitWords text="narrated" delay={0.5} wordClassName="text-gradient-saffron" />
            <SplitWords text="live." delay={0.6} wordClassName="text-gradient-saffron" />
          </span>
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.8 }}
          className="mt-6 max-w-xl text-[17px] leading-relaxed text-white/70 md:text-[19px]"
        >
          Talk to Nura like you'd talk to a friend who's been everywhere. She plans the route, finds the fares and
          stays — then walks you through the destination in a 360° panorama before you ever pack a bag.
        </motion.p>

        {/* Ask bar */}
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1, duration: 0.8 }}
          className="mt-10 w-full max-w-2xl"
        >
          <button
            onClick={onStart}
            className="group relative flex w-full items-center gap-3 rounded-[22px] p-[1.5px] text-left"
            aria-label="Start planning with Nura"
          >
            <span className="conic-ring absolute inset-0 rounded-[22px] opacity-80 blur-[1px]" />
            <span className="relative flex w-full items-center gap-3 rounded-[21px] bg-ink-950/80 px-4 py-3.5 backdrop-blur-xl md:px-5 md:py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-peacock-300 to-peacock-600 text-ink-950 shadow-glow-teal">
                <Mic size={18} />
              </span>
              <span className="flex-1 truncate text-[15px] text-white/90 md:text-[17px]">
                <span className="mr-1 text-white/45">Ask Nura:</span>
                {typed}
                <span className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[3px] animate-pulse bg-marigold-400" />
              </span>
              <span className="btn-sunrise hidden shrink-0 px-5 py-2.5 text-[14px] sm:inline-flex">
                Plan my trip <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </span>
          </button>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-white/55">
            <span className="flex items-center gap-1.5"><Sparkles size={14} className="text-marigold-400" /> 2 free messages, no sign-up</span>
            <span className="flex items-center gap-1.5"><Rotate3d size={14} className="text-peacock-300" /> 360° tours always free</span>
            <span className="flex items-center gap-1.5"><Languages size={14} className="text-rani-400" /> हिंदी · Hinglish · English</span>
          </div>
        </motion.div>
      </motion.div>

      {/* Current slide caption + progress */}
      <div className="absolute bottom-[150px] right-6 z-10 hidden w-[260px] md:right-10 md:block">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.name}
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.5 }}
            className="mb-3 text-right"
          >
            <div className="font-display text-[22px] italic text-white">{current.name}</div>
            <div className="flex items-center justify-end gap-1 text-[12px] text-white/60"><MapPin size={12} /> {current.place}</div>
          </motion.div>
        </AnimatePresence>
        <div className="flex gap-1.5">
          {HERO_SLIDES.map((s, i) => (
            <button key={s.name} onClick={() => setSlide(i)} className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-white/20" aria-label={`Show ${s.name}`}>
              {i === slide && (
                <motion.span className="absolute inset-y-0 left-0 bg-marigold-400" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: 6.5, ease: 'linear' }} />
              )}
              {i < slide && <span className="absolute inset-0 bg-white/60" />}
            </button>
          ))}
        </div>
      </div>

      {/* Parallax monument skyline */}
      <IndiaSkyline
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-[170px] md:h-[220px]"
        far="rgba(255,255,255,0.05)"
        mid="rgba(255,255,255,0.10)"
        near="#FBF6EE"
        farStyle={{ y: farY }}
        midStyle={{ y: midY }}
        draw
      />

      {/* Scroll cue */}
      <motion.a
        href="#guide"
        className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2 text-ink-500"
        animate={{ y: [0, 6, 0] }} transition={{ duration: 2, repeat: Infinity }}
        aria-label="Scroll down"
      >
        <div className="flex h-9 w-6 justify-center rounded-full border-2 border-ink-400/50 pt-1.5">
          <span className="h-2 w-1 rounded-full bg-saffron-500" />
        </div>
      </motion.a>
    </section>
  );
};

/* ─── Marquee ─────────────────────────────────────────────────────────────── */
const DestinationMarquee = () => {
  const names = ['Agra', 'Jaipur', 'Varanasi', 'Kerala', 'Ladakh', 'Amritsar', 'Goa', 'Srinagar', 'Jaisalmer', 'Kolkata', 'Rishikesh', 'Hampi', 'Udaipur', 'Darjeeling', 'Munnar', 'Shillong'];
  return (
    <div className="relative overflow-hidden border-y border-ink-900/5 bg-sand-100 py-6">
      <div className="mask-fade-x flex">
        <div className="flex shrink-0 animate-marquee items-center gap-10 pr-10 hover:[animation-play-state:paused]">
          {[...names, ...names].map((n, i) => (
            <span key={i} className="flex items-center gap-10 whitespace-nowrap font-display text-[28px] font-light italic text-ink-900/70 md:text-[34px]">
              {n}
              <svg width="14" height="14" viewBox="0 0 14 14" className="text-saffron-500" aria-hidden="true">
                <path d="M7 0c1.5 3 1.5 5 0 7-1.5-2-1.5-4 0-7zM7 7c1.5 3 1.5 5 0 7-1.5-2-1.5-4 0-7zM0 7c3-1.5 5-1.5 7 0-2 1.5-4 1.5-7 0zM7 7c3-1.5 5-1.5 7 0-2 1.5-4 1.5-7 0z" fill="currentColor" />
              </svg>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ─── Live 360° Guide ─────────────────────────────────────────────────────── */
const NARRATION = 'Aap Dashashwamedh Ghat par khade hain. Har shaam saat pujari ek saath Ganga Aarti karte hain — right of you, notice the brass lamps being lit…';

const LiveGuideSection = ({ onStart }) => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'center center'] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.86, 1]);
  const rotateX = useTransform(scrollYProgress, [0, 1], [14, 0]);
  const [typed, setTyped] = useState('');
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!started) return;
    let i = 0;
    const t = setInterval(() => {
      i += 1;
      setTyped(NARRATION.slice(0, i));
      if (i >= NARRATION.length) clearInterval(t);
    }, 28);
    return () => clearInterval(t);
  }, [started]);

  return (
    <section id="guide" ref={ref} className="relative overflow-hidden bg-ink-950 py-28 text-white md:py-36">
      <StarField count={70} className="opacity-60" />
      <div className="absolute left-1/2 top-0 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-peacock-500/10 blur-[140px]" />
      <div className="bg-jaali-light absolute inset-0 opacity-60" />

      <div className="relative mx-auto max-w-7xl px-6 md:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <Reveal><div className="eyebrow mb-5 text-peacock-300">Free · Immersive · Narrated live</div></Reveal>
          <h2 className="font-display text-[40px] font-light leading-[1.05] tracking-tight md:text-[64px]">
            <SplitWords text="Stand on the ghats." />
            <br />
            <span className="italic text-gradient-peacock"><SplitWords text="Your guide is already talking." delay={0.2} /></span>
          </h2>
          <Reveal delay={0.2}>
            <p className="mx-auto mt-6 max-w-2xl text-[17px] leading-relaxed text-white/60">
              Ask to see any place and Nura opens a full panorama. Drag to look around, tap a hotspot to walk to the
              next spot — and interrupt with a question whenever you like. It's a private tour, in your language, for free.
            </p>
          </Reveal>
        </div>

        {/* Mock immersive viewer */}
        <motion.div
          style={{ scale, rotateX, transformPerspective: 1400 }}
          onViewportEnter={() => setStarted(true)}
          viewport={{ once: true, margin: '-150px' }}
          className="relative mx-auto mt-16 max-w-6xl"
        >
          <div className="absolute -inset-px rounded-[30px] bg-gradient-to-b from-white/25 to-white/0" />
          <div className="relative aspect-[16/9] overflow-hidden rounded-[30px] border border-white/10 shadow-[0_60px_120px_-30px_rgba(0,0,0,0.8)] md:aspect-[21/9]">
            {/* Panning panorama */}
            <div
              className="absolute inset-0 animate-pano-pan"
              style={{
                backgroundImage: `url(${IMG.varanasiGhats(2400)})`,
                backgroundSize: '180% auto',
                backgroundRepeat: 'no-repeat',
              }}
            />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(5,8,26,0.75)_100%)]" />

            {/* Top HUD */}
            <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4 md:p-6">
              <div className="glass-dark flex items-center gap-3 rounded-2xl px-3 py-2 md:px-4">
                <span className="text-lg">🌊</span>
                <div>
                  <div className="text-[13px] font-semibold md:text-[15px]">Dashashwamedh Ghat</div>
                  <div className="flex items-center gap-1 text-[11px] text-peacock-300"><MapPin size={10} /> Varanasi, Uttar Pradesh</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-full bg-rani-500 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Live guide
                </span>
                <span className="glass-dark hidden h-9 w-9 items-center justify-center rounded-full sm:flex">
                  <Compass size={16} className="animate-spin-slow text-marigold-400" />
                </span>
              </div>
            </div>

            {/* Hotspots */}
            {[
              { left: '22%', top: '46%', label: 'Ganga Aarti platform' },
              { left: '58%', top: '38%', label: 'Walk to Manikarnika →' },
              { left: '78%', top: '58%', label: 'Morning boat ride' },
            ].map((h, i) => (
              <motion.div
                key={h.label}
                className="group absolute hidden sm:block"
                style={{ left: h.left, top: h.top }}
                initial={{ opacity: 0, scale: 0.5 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 0.6 + i * 0.25, type: 'spring' }}
              >
                <span className="absolute -inset-3 animate-ping-soft rounded-full bg-marigold-400/40" />
                <span className="relative flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-marigold-500 shadow-glow">
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                </span>
                <span className="glass-dark absolute left-8 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-medium opacity-90">
                  {h.label}
                </span>
              </motion.div>
            ))}

            {/* Narration card */}
            <div className="absolute inset-x-3 bottom-3 md:inset-x-auto md:bottom-6 md:left-6 md:w-[440px]">
              <div className="glass-dark rounded-2xl p-4">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-peacock-300 to-peacock-600">
                      <Headphones size={13} className="text-ink-950" />
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-peacock-300">Nura · Tour guide</span>
                  </div>
                  <VoiceBars bars={6} className="h-4 text-peacock-300" />
                </div>
                <p className="min-h-[64px] text-[13px] leading-relaxed text-white/85 md:text-[14px]">
                  {typed}
                  <span className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-[2px] animate-pulse bg-peacock-300" />
                </p>
              </div>
            </div>

            {/* Controls hint */}
            <div className="absolute bottom-6 right-6 hidden items-center gap-2 text-[11px] text-white/50 md:flex">
              <ScanEye size={13} /> Drag to look around · Scroll to zoom
            </div>
          </div>
        </motion.div>

        {/* Feature trio */}
        <div className="mx-auto mt-16 grid max-w-5xl gap-4 md:grid-cols-3">
          {[
            { icon: Rotate3d, title: 'True 360° panoramas', body: 'Equirectangular scenes of temples, forts, ghats and palaces — explore at your own pace.' },
            { icon: Volume2, title: 'A guide who listens', body: 'Narration in your language. Ask “who built this?” mid-tour and get an answer instantly.' },
            { icon: Route, title: 'From looking to booking', body: 'Loved it? One tap for trains, hotels and a day-by-day plan around that very spot.' },
          ].map((f, i) => (
            <Reveal key={f.title} delay={i * 0.1}>
              <div className="group h-full rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition-colors duration-300 hover:border-peacock-400/30 hover:bg-white/[0.06]">
                <f.icon size={22} className="mb-4 text-peacock-300 transition-transform duration-300 group-hover:-translate-y-0.5" />
                <div className="mb-1.5 text-[16px] font-semibold">{f.title}</div>
                <p className="text-[14px] leading-relaxed text-white/55">{f.body}</p>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal className="mt-12 text-center">
          <button onClick={onStart} className="group inline-flex items-center gap-2 rounded-full border border-white/15 px-6 py-3 text-[14px] font-medium text-white transition-colors hover:border-peacock-300/50 hover:bg-white/5">
            Try a tour — say “Taj Mahal 360° dikhao”
            <ArrowUpRight size={16} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </button>
        </Reveal>
      </div>
    </section>
  );
};

/* ─── Voice + chat ────────────────────────────────────────────────────────── */
const ORB_STATES = [
  { key: 'listening', label: 'Listening…', color: 'from-peacock-300 via-peacock-500 to-ink-700' },
  { key: 'thinking', label: 'Finding fares & stays…', color: 'from-marigold-400 via-saffron-500 to-rani-600' },
  { key: 'speaking', label: 'Nura is speaking', color: 'from-marigold-300 via-rani-400 to-ink-700' },
];

const VoiceSection = ({ onStart }) => {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setS((v) => (v + 1) % ORB_STATES.length), 2600);
    return () => clearInterval(t);
  }, []);
  const st = ORB_STATES[s];

  const chat = [
    { role: 'user', text: 'Mujhe December mein Kerala jaana hai, 5 din, budget ₹30,000.' },
    { role: 'agent', text: 'Perfect timing — December is dry and green. Here’s a plan: Kochi → Munnar → Thekkady → Alleppey houseboat. Total ₹27,400 for 5 days.' },
  ];

  return (
    <section id="voice" className="relative overflow-hidden bg-sand-100 py-28 md:py-36">
      <div className="bg-jaali absolute inset-0" />
      <div className="absolute -right-40 top-20 h-[500px] w-[500px] rounded-full bg-saffron-400/20 blur-[120px]" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-6 md:px-10 lg:grid-cols-2">
        {/* Orb showcase */}
        <Reveal className="order-2 lg:order-1">
          <div className="relative mx-auto aspect-square w-full max-w-[500px]">
            <div className="absolute inset-0 rounded-[40px] bg-night-gradient shadow-lift" />
            <StarField count={40} className="rounded-[40px] opacity-70" />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="relative flex h-[220px] w-[220px] items-center justify-center md:h-[260px] md:w-[260px]">
                {[0, 1, 2].map((r) => (
                  <span key={r} className="absolute inset-0 animate-ping-soft rounded-full border border-white/20" style={{ animationDelay: `${r * 0.8}s` }} />
                ))}
                <span className="conic-ring absolute -inset-2 rounded-full opacity-60 blur-xl" />
                <motion.div
                  key={st.key}
                  initial={{ scale: 0.92, opacity: 0.6 }}
                  animate={{ scale: [1, 1.05, 1], opacity: 1 }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                  className={`relative h-full w-full rounded-full bg-gradient-to-br ${st.color} shadow-[inset_-20px_-30px_60px_rgba(0,0,0,0.35),inset_20px_20px_60px_rgba(255,255,255,0.35)]`}
                >
                  <div className="absolute left-[18%] top-[14%] h-[30%] w-[38%] rounded-full bg-white/40 blur-xl" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <VoiceBars bars={7} className="h-12 text-white/90" />
                  </div>
                </motion.div>
              </div>
              <AnimatePresence mode="wait">
                <motion.div key={st.label} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                  className="glass-dark mt-10 rounded-full px-4 py-2 text-[13px] font-medium text-white/85">
                  {st.label}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Floating language chips */}
            {[
              { t: 'नमस्ते', c: 'left-[-4%] top-[14%]', d: 0 },
              { t: 'Hinglish ✓', c: 'right-[-6%] top-[30%]', d: 1.2 },
              { t: 'English', c: 'left-[2%] bottom-[16%]', d: 2.2 },
            ].map((chip) => (
              <motion.span
                key={chip.t}
                className={`glass-light absolute ${chip.c} rounded-full px-4 py-2 text-[13px] font-semibold text-ink-800 shadow-card`}
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 5, repeat: Infinity, delay: chip.d, ease: 'easeInOut' }}
              >
                {chip.t}
              </motion.span>
            ))}
          </div>
        </Reveal>

        {/* Copy + chat */}
        <div className="order-1 lg:order-2">
          <Reveal><div className="eyebrow mb-5 text-saffron-600">Voice-first travel agent</div></Reveal>
          <h2 className="font-display text-[40px] font-light leading-[1.05] tracking-tight md:text-[58px]">
            <SplitWords text="Just say it." />
            <span className="italic text-gradient-saffron"><SplitWords text="Nura handles the rest." delay={0.15} /></span>
          </h2>
          <Reveal delay={0.15}>
            <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-ink-500">
              Speak naturally — switch languages mid-sentence, interrupt, change your mind. Nura searches flights,
              trains and stays live, keeps your budget in view, and answers out loud.
            </p>
          </Reveal>

          <div className="mt-10 space-y-3">
            {chat.map((m, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 16, x: m.role === 'user' ? 20 : -20 }}
                whileInView={{ opacity: 1, y: 0, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.2 + i * 0.5, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {m.role === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-ink-900 px-4 py-3 text-[14px] leading-relaxed text-white shadow-card">
                    {m.text}
                  </div>
                ) : (
                  <div className="flex max-w-[90%] gap-3">
                    <span className="mt-1 h-8 w-8 shrink-0 rounded-full bg-gradient-to-br from-marigold-400 via-saffron-500 to-rani-500 shadow-glow" />
                    <div className="rounded-2xl rounded-tl-md border border-ink-900/5 bg-white px-4 py-3 text-[14px] leading-relaxed text-ink-800 shadow-card">
                      {m.text}
                    </div>
                  </div>
                )}
              </motion.div>
            ))}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 1.3, duration: 0.6 }}
              className="ml-11 grid grid-cols-3 gap-2"
            >
              {[
                { icon: Plane, k: 'Flight', v: '₹5,840' },
                { icon: Building2, k: 'Stays', v: '₹12,600' },
                { icon: Wallet, k: 'Left', v: '₹2,600' },
              ].map((c) => (
                <div key={c.k} className="rounded-xl border border-ink-900/5 bg-white/80 p-3 shadow-card">
                  <c.icon size={14} className="mb-1.5 text-saffron-500" />
                  <div className="text-[11px] text-ink-400">{c.k}</div>
                  <div className="text-[15px] font-bold text-ink-900">{c.v}</div>
                </div>
              ))}
            </motion.div>
          </div>

          <Reveal delay={0.2} className="mt-10">
            <button onClick={onStart} className="btn-sunrise px-6 py-3.5 text-[15px]">
              <Mic size={16} /> Talk to Nura — free
            </button>
          </Reveal>
        </div>
      </div>
    </section>
  );
};

/* ─── Scroll-drawn journey ────────────────────────────────────────────────── */
const JOURNEY_D = 'M 80 400 C 250 390, 250 170, 420 180 S 620 420, 780 330 S 980 90, 1120 120';
const STOPS = [
  { x: 80, y: 400, at: 0.02, city: 'Delhi', step: 'Ask in your words', icon: Mic },
  { x: 420, y: 180, at: 0.36, city: 'Agra', step: 'Preview it in 360°', icon: Rotate3d },
  { x: 780, y: 330, at: 0.68, city: 'Jaipur', step: 'Trains, flights & stays', icon: Train },
  { x: 1120, y: 120, at: 0.97, city: 'Udaipur', step: 'Itinerary as PDF', icon: FileDown },
];

const JourneySection = () => {
  const ref = useRef(null);
  const pathRef = useRef(null);
  const planeRef = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 75%', 'end 60%'] });
  const p = useSpring(scrollYProgress, { stiffness: 90, damping: 24 });
  const [reached, setReached] = useState(0);

  useMotionValueEvent(p, 'change', (v) => {
    const path = pathRef.current;
    if (path && planeRef.current) {
      const len = path.getTotalLength();
      const t = Math.max(0, Math.min(1, v));
      const pt = path.getPointAtLength(len * t);
      const ahead = path.getPointAtLength(Math.min(len, len * t + 1));
      const ang = (Math.atan2(ahead.y - pt.y, ahead.x - pt.x) * 180) / Math.PI;
      planeRef.current.setAttribute('transform', `translate(${pt.x} ${pt.y}) rotate(${ang})`);
    }
    setReached(STOPS.filter((s) => v >= s.at).length);
  });

  return (
    <section ref={ref} className="relative overflow-hidden bg-sand-50 py-28 md:py-36">
      <div className="mx-auto max-w-7xl px-6 md:px-10">
        <div className="max-w-2xl">
          <Reveal><div className="eyebrow mb-5 text-rani-500">One conversation</div></Reveal>
          <h2 className="font-display text-[40px] font-light leading-[1.05] tracking-tight md:text-[58px]">
            <SplitWords text="From a passing thought" />
            <span className="italic text-gradient-saffron"><SplitWords text="to a planned journey." delay={0.15} /></span>
          </h2>
        </div>

        <div className="relative mt-14 overflow-x-auto scrollbar-hide">
          <svg viewBox="0 0 1200 500" className="h-auto w-full min-w-[720px]">
            <defs>
              <linearGradient id="route" x1="0" x2="1">
                <stop offset="0%" stopColor="#FFB627" />
                <stop offset="50%" stopColor="#FF8A3D" />
                <stop offset="100%" stopColor="#E0457B" />
              </linearGradient>
            </defs>
            <path d={JOURNEY_D} fill="none" stroke="rgba(10,16,41,0.12)" strokeWidth="2" strokeDasharray="3 9" strokeLinecap="round" />
            <motion.path ref={pathRef} d={JOURNEY_D} fill="none" stroke="url(#route)" strokeWidth="4" strokeLinecap="round" style={{ pathLength: p }} />
            {STOPS.map((s, i) => (
              <g key={s.city} transform={`translate(${s.x} ${s.y})`}>
                <motion.circle r="26" fill="rgba(255,138,61,0.15)" animate={{ scale: reached > i ? 1 : 0 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }} />
                <circle r="10" fill={reached > i ? '#FF8A3D' : '#fff'} stroke={reached > i ? '#fff' : 'rgba(10,16,41,0.2)'} strokeWidth="3" style={{ transition: 'fill .4s' }} />
              </g>
            ))}
            <g ref={planeRef} transform="translate(80 400)">
              <circle r="18" fill="#0A1029" />
              <path d="M-7 -5 L9 0 L-7 5 L-4 0 Z M-3 -1 L-9 -8 L-6 -8 L4 -1 Z M-3 1 L-9 8 L-6 8 L4 1 Z" fill="#FFC94D" />
            </g>
          </svg>

          {/* HTML labels positioned over the SVG */}
          <div className="pointer-events-none absolute inset-0 min-w-[720px]">
            {STOPS.map((s, i) => (
              <motion.div
                key={s.city}
                className="absolute"
                style={{ left: `${(s.x / 1200) * 100}%`, top: `${(s.y / 500) * 100}%` }}
                animate={{ opacity: reached > i ? 1 : 0.25, y: reached > i ? 0 : 8 }}
                transition={{ duration: 0.5 }}
              >
                <div className={`ml-[-20px] w-[200px] ${s.y > 250 ? '-translate-y-[120%]' : 'translate-y-[30%]'} ${i === STOPS.length - 1 ? '-translate-x-[70%]' : ''}`}>
                  <div className="glass-light rounded-2xl p-3 shadow-card">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ink-900 text-marigold-400"><s.icon size={14} /></span>
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">{s.city}</div>
                        <div className="text-[14px] font-semibold text-ink-900">{s.step}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

/* ─── Destinations bento ──────────────────────────────────────────────────── */
const DestinationsSection = ({ onStart }) => {
  const picks = DESTINATIONS.slice(0, 7);
  const spans = ['md:col-span-2 md:row-span-2', '', '', 'md:row-span-2', '', 'md:col-span-2', ''];
  return (
    <section id="destinations" className="relative bg-sand-100 py-28 md:py-36">
      <div className="mx-auto max-w-7xl px-6 md:px-10">
        <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <Reveal><div className="eyebrow mb-5 text-peacock-700">Where travellers are headed</div></Reveal>
            <h2 className="font-display text-[40px] font-light leading-[1.05] tracking-tight md:text-[58px]">
              <SplitWords text="Twenty-eight states." />
              <span className="italic text-gradient-saffron"><SplitWords text="Endless stories." delay={0.15} /></span>
            </h2>
          </div>
          <Reveal delay={0.1}>
            <p className="max-w-sm text-[15px] leading-relaxed text-ink-500">
              Tap any destination and Nura starts planning — season, budget, the lot.
            </p>
          </Reveal>
        </div>

        <div className="grid auto-rows-[220px] grid-cols-1 gap-4 sm:grid-cols-2 md:auto-rows-[240px] md:grid-cols-4">
          {picks.map((d, i) => (
            <Reveal key={d.name} delay={(i % 4) * 0.08} className={spans[i]}>
              <TiltCard max={6} className="group h-full rounded-[24px]">
                <button
                  onClick={onStart}
                  className="relative block h-full w-full overflow-hidden rounded-[24px] text-left shadow-card"
                >
                  <img src={d.img(1000)} alt={`${d.name}, ${d.state}`} loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-110" />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-ink-950/20 to-transparent" />
                  <div className="absolute left-4 top-4 rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-md">
                    {d.tag}
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-5" style={{ transform: 'translateZ(40px)' }}>
                    <div className="font-display text-[26px] font-medium leading-none text-white md:text-[30px]">{d.name}</div>
                    <div className="mt-1 flex items-center gap-1 text-[12px] text-white/70"><MapPin size={11} /> {d.state}</div>
                    <p className="mt-3 max-h-0 overflow-hidden text-[13px] leading-relaxed text-white/80 opacity-0 transition-all duration-500 group-hover:max-h-24 group-hover:opacity-100">
                      {d.line}
                    </p>
                  </div>
                  <span className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white text-ink-900 opacity-0 transition-all duration-300 group-hover:opacity-100">
                    <ArrowUpRight size={16} />
                  </span>
                </button>
              </TiltCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ─── How it works ────────────────────────────────────────────────────────── */
const HowItWorks = () => (
  <section id="how" className="relative overflow-hidden bg-ink-900 py-28 text-white md:py-36">
    <div className="bg-jaali-light absolute inset-0" />
    <div className="absolute -left-40 bottom-0 h-[500px] w-[500px] rounded-full bg-saffron-500/10 blur-[120px]" />
    <div className="relative mx-auto max-w-7xl px-6 md:px-10">
      <div className="mx-auto mb-16 max-w-2xl text-center">
        <Reveal><div className="eyebrow mb-5 text-marigold-400">How it works</div></Reveal>
        <h2 className="font-display text-[40px] font-light leading-[1.05] tracking-tight md:text-[58px]">
          <SplitWords text="Three steps." /> <span className="italic text-gradient-saffron"><SplitWords text="Zero tabs." delay={0.15} /></span>
        </h2>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        {[
          { n: '01', icon: Mic, title: 'Tell Nura your idea', body: 'Type or talk — “a cool weekend from Bangalore under ₹10k”. Vague is fine; she asks the right follow-ups.' },
          { n: '02', icon: ScanEye, title: 'Look before you leap', body: 'Step inside the destination in 360°. Your guide narrates what you see and answers as you explore.' },
          { n: '03', icon: FileDown, title: 'Leave with a plan', body: 'Compare fares, pick stays, and download a day-by-day itinerary with a budget that adds up.' },
        ].map((s, i) => (
          <Reveal key={s.n} delay={i * 0.12}>
            <div className="group relative h-full overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent p-8 transition-all duration-500 hover:-translate-y-1 hover:border-marigold-400/30">
              <div className="absolute -right-4 -top-6 font-display text-[140px] font-light leading-none text-white/[0.04] transition-colors duration-500 group-hover:text-marigold-400/10">{s.n}</div>
              <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-saffron-gradient shadow-glow">
                <s.icon size={20} className="text-white" />
              </div>
              <div className="mb-2 text-[20px] font-semibold">{s.title}</div>
              <p className="text-[15px] leading-relaxed text-white/55">{s.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </div>
  </section>
);

/* ─── Capabilities grid ───────────────────────────────────────────────────── */
const CapabilitiesSection = () => {
  const caps = [
    { icon: Plane, title: 'Flights', body: 'Live fares across Indian carriers, in ₹.', tint: 'text-saffron-500 bg-saffron-500/10' },
    { icon: Train, title: 'Trains', body: 'Routes, timings and class-wise availability.', tint: 'text-peacock-600 bg-peacock-500/10' },
    { icon: Building2, title: 'Stays', body: 'Heritage havelis to beach homestays.', tint: 'text-rani-500 bg-rani-500/10' },
    { icon: Wallet, title: 'Budget planner', body: 'Every rupee accounted for, day by day.', tint: 'text-marigold-500 bg-marigold-500/15' },
    { icon: CloudSun, title: 'Weather & seasons', body: 'Know when to go — and what to pack.', tint: 'text-peacock-600 bg-peacock-500/10' },
    { icon: Landmark, title: 'Local knowledge', body: 'History, etiquette and hidden gems.', tint: 'text-saffron-600 bg-saffron-500/10' },
    { icon: FileDown, title: 'Itinerary PDF', body: 'Download and share your plan in one tap.', tint: 'text-rani-500 bg-rani-500/10' },
    { icon: Globe2, title: 'Web-sourced answers', body: 'Cited, up-to-date travel information.', tint: 'text-ink-600 bg-ink-600/10' },
  ];
  return (
    <section className="relative bg-sand-50 py-28 md:py-32">
      <div className="mx-auto max-w-7xl px-6 md:px-10">
        <div className="mb-12 max-w-2xl">
          <Reveal><div className="eyebrow mb-5 text-saffron-600">Everything in one place</div></Reveal>
          <h2 className="font-display text-[36px] font-light leading-[1.08] tracking-tight md:text-[48px]">
            A full travel desk, <span className="italic text-gradient-saffron">in one conversation.</span>
          </h2>
        </div>
        <div className="grid gap-px overflow-hidden rounded-[28px] border border-ink-900/5 bg-ink-900/5 sm:grid-cols-2 lg:grid-cols-4">
          {caps.map((c, i) => (
            <Reveal key={c.title} delay={(i % 4) * 0.06}>
              <div className="group h-full bg-sand-50 p-7 transition-colors duration-300 hover:bg-white">
                <span className={`mb-5 flex h-11 w-11 items-center justify-center rounded-xl ${c.tint} transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6`}>
                  <c.icon size={20} />
                </span>
                <div className="mb-1 text-[16px] font-semibold text-ink-900">{c.title}</div>
                <p className="text-[14px] leading-relaxed text-ink-500">{c.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ─── Final CTA ───────────────────────────────────────────────────────────── */
const FinalCTA = ({ onStart }) => (
  <section className="relative overflow-hidden bg-ink-950 pb-[200px] pt-28 text-white md:pt-36">
    <StarField count={80} />
    <div className="absolute left-1/2 top-1/3 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-gradient-to-r from-marigold-500/20 via-saffron-500/20 to-rani-500/20 blur-[120px]" />
    <div className="relative mx-auto max-w-4xl px-6 text-center">
      <Reveal><div className="eyebrow mb-6 text-marigold-400">Your next trip starts with a sentence</div></Reveal>
      <h2 className="font-display text-[44px] font-light leading-[1.02] tracking-tight md:text-[76px]">
        <SplitWords text="Kahan chalein?" />
      </h2>
      <Reveal delay={0.2}>
        <p className="mx-auto mt-6 max-w-xl text-[17px] text-white/60">
          Start free — two messages on us, and every 360° tour is always free. Sign up to save trips and keep planning.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Magnetic>
            <button onClick={onStart} className="btn-sunrise px-8 py-4 text-[16px]">
              <Sparkles size={17} /> Start planning free
            </button>
          </Magnetic>
          <Link to="/auth?mode=signup" className="rounded-full border border-white/20 px-8 py-4 text-[16px] font-medium text-white transition-colors hover:bg-white/10">
            Create an account
          </Link>
        </div>
      </Reveal>
    </div>
    <FlightPath className="pointer-events-none absolute inset-x-0 bottom-[120px] h-[200px] w-full opacity-50" duration={14} />
    <IndiaSkyline className="pointer-events-none absolute inset-x-0 bottom-0 h-[180px] md:h-[220px]" far="rgba(255,255,255,0.04)" mid="rgba(255,255,255,0.09)" near="#0A1029" />
  </section>
);

/* ─── Footer ──────────────────────────────────────────────────────────────── */
const Footer = () => (
  <footer className="bg-ink-900 pb-10 pt-16 text-white/60">
    <div className="mx-auto grid max-w-7xl gap-10 px-6 md:grid-cols-4 md:px-10">
      <div className="md:col-span-2">
        <Logo dark showTagline />
        <p className="mt-5 max-w-sm text-[14px] leading-relaxed">
          An AI voice travel agent built for India — plan, preview in 360°, and book, all in one conversation.
        </p>
      </div>
      <div>
        <div className="mb-4 text-[12px] font-semibold uppercase tracking-[0.2em] text-white/90">Explore</div>
        <ul className="space-y-2.5 text-[14px]">
          {NAV.map((n) => <li key={n.href}><a href={n.href} className="transition-colors hover:text-marigold-400">{n.label}</a></li>)}
        </ul>
      </div>
      <div>
        <div className="mb-4 text-[12px] font-semibold uppercase tracking-[0.2em] text-white/90">Account</div>
        <ul className="space-y-2.5 text-[14px]">
          <li><Link to="/auth?mode=login" className="transition-colors hover:text-marigold-400">Log in</Link></li>
          <li><Link to="/auth?mode=signup" className="transition-colors hover:text-marigold-400">Sign up</Link></li>
          <li><Link to="/chat" className="transition-colors hover:text-marigold-400">Open planner</Link></li>
        </ul>
      </div>
    </div>
    <div className="mx-auto mt-14 flex max-w-7xl flex-col items-center justify-between gap-3 border-t border-white/10 px-6 pt-6 text-[12px] md:flex-row md:px-10">
      <span>© {new Date().getFullYear()} NuraTravel. Made for India.</span>
      <span className="flex items-center gap-1.5"><Compass size={12} className="text-marigold-400" /> Atithi Devo Bhava</span>
    </div>
  </footer>
);
