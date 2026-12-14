import React, { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { Eye, EyeOff, Loader2, Sparkles, MapPin, Plane, Building2, Mic, Rotate3d, User, Mail, Lock, ArrowLeft, Headphones } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Logo } from '../components/brand/Logo';
import { DESTINATIONS } from '../components/brand/media';
import { IndiaSkyline, FlightPath } from '../components/brand/IndiaSkyline';
import { VoiceBars, StarField } from '../components/fx/Motion';

export const AuthPage = () => {
  const [searchParams] = useSearchParams();
  const defaultMode = searchParams.get('mode') === 'login' ? 'login' : 'signup';

  const [mode, setMode] = useState(defaultMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const navigate = useNavigate();

  // Password strength logic
  const calculateStrength = (pwd) => {
    let score = 0;
    if (pwd.length > 7) score += 1;
    if (/[A-Z]/.test(pwd)) score += 1;
    if (/[0-9]/.test(pwd)) score += 1;
    if (/[^A-Za-z0-9]/.test(pwd)) score += 1;
    return score; // 0-4
  };

  const strength = calculateStrength(password);

  let strengthLabel = 'Weak';
  let strengthColor = 'bg-red-500';
  if (strength === 2 || strength === 3) {
    strengthLabel = 'Medium';
    strengthColor = 'bg-marigold-500';
  } else if (strength === 4) {
    strengthLabel = 'Strong';
    strengthColor = 'bg-peacock-500';
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (mode === 'signup') {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        setLoading(false);
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        setLoading(false);
        return;
      }
    }

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              first_name: name,
            }
          }
        });
        if (error) throw error;

        if (data?.user?.id) {
          await supabase.from('users').upsert({ id: data.user.id });
        }

        navigate('/chat');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        navigate('/chat');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFreeTier = () => {
    // Treat as guest
    navigate('/chat');
  };

  return (
    <div className="flex min-h-screen bg-sand-100 font-sans">
      <ShowcasePanel />

      {/* ── Right Panel — Auth Form ─────────────────────────────────────── */}
      <div className="relative flex w-full flex-col overflow-y-auto lg:w-[46%]">
        <div className="bg-jaali pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full bg-saffron-400/20 blur-[110px]" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-[380px] w-[380px] rounded-full bg-peacock-400/15 blur-[110px]" />

        {/* Mobile header */}
        <div className="relative z-10 flex items-center justify-between px-6 pt-6 lg:hidden">
          <Link to="/"><Logo size={32} /></Link>
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-6 py-10 sm:px-8">
          <Link to="/" className="group mb-10 hidden w-fit items-center gap-1.5 text-[13px] font-medium text-ink-400 transition-colors hover:text-ink-900 lg:flex">
            <ArrowLeft size={14} className="transition-transform group-hover:-translate-x-0.5" /> Back to home
          </Link>

          {/* Mode switch */}
          <div className="mb-8 grid grid-cols-2 rounded-full border border-ink-900/5 bg-white/70 p-1 shadow-card backdrop-blur">
            {[
              { key: 'signup', label: 'Sign up' },
              { key: 'login', label: 'Log in' },
            ].map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMode(m.key)}
                className={`relative rounded-full py-2.5 text-[13px] font-semibold transition-colors ${mode === m.key ? 'text-white' : 'text-ink-500 hover:text-ink-900'}`}
              >
                {mode === m.key && (
                  <motion.span layoutId="auth-mode" className="absolute inset-0 rounded-full bg-ink-900 shadow-lift" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />
                )}
                <span className="relative">{m.label}</span>
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={mode}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="mb-7"
            >
              <h2 className="font-display text-[34px] font-normal leading-tight tracking-tight text-ink-900">
                {mode === 'signup' ? <>Begin your <span className="italic text-gradient-saffron">journey</span></> : <>Welcome <span className="italic text-gradient-saffron">back</span></>}
              </h2>
              <p className="mt-2 text-[14px] text-ink-500">
                {mode === 'signup' ? 'Create an account to save trips and plan without limits.' : 'Log in to continue your travel planning.'}
              </p>
            </motion.div>
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="space-y-4">
            <AnimatePresence initial={false}>
              {mode === 'signup' && (
                <motion.div
                  key="name"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25 }}
                  className="overflow-hidden"
                >
                  <label className="mb-1.5 block text-[12px] font-semibold text-ink-700">Full name</label>
                  <div className="relative">
                    <User size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="field pl-10"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              <label className="mb-1.5 block text-[12px] font-semibold text-ink-700">Email</label>
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="field pl-10"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-semibold text-ink-700">Password</label>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="field pl-10 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ink-900/5 hover:text-ink-900"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {/* Password Strength Indicator (Signup only) */}
              {mode === 'signup' && password.length > 0 && (
                <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-2.5 flex items-center gap-3">
                  <div className="flex h-1.5 flex-1 gap-1">
                    {[...Array(4)].map((_, i) => (
                      <div key={i} className="relative flex-1 overflow-hidden rounded-full bg-ink-900/[0.07]">
                        <motion.div
                          className={`absolute inset-0 rounded-full ${strengthColor}`}
                          initial={false}
                          animate={{ scaleX: i < strength ? 1 : 0 }}
                          style={{ originX: 0 }}
                          transition={{ duration: 0.35, delay: i * 0.04 }}
                        />
                      </div>
                    ))}
                  </div>
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${strength < 2 ? 'text-red-500' : strength < 4 ? 'text-marigold-500' : 'text-peacock-600'}`}>
                    {strengthLabel}
                  </span>
                </motion.div>
              )}
            </div>

            <AnimatePresence initial={false}>
              {mode === 'signup' && (
                <motion.div
                  key="confirm"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25 }}
                  className="overflow-hidden"
                >
                  <label className="mb-1.5 block text-[12px] font-semibold text-ink-700">Confirm password</label>
                  <div className="relative">
                    <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="field pl-10"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, x: 0 }}
                  animate={{ opacity: 1, x: [0, -8, 8, -5, 5, 0] }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45 }}
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 p-3 text-[13px] text-red-700"
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">!</span>
                  <span>{error}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {mode === 'signup' && (
              <div className="flex items-start gap-2.5 pt-1">
                <input type="checkbox" id="tips" className="mt-0.5 h-4 w-4 cursor-pointer rounded border-ink-300 accent-saffron-500" />
                <label htmlFor="tips" className="cursor-pointer text-[12px] leading-snug text-ink-500">
                  Send me travel tips and offers. By signing up you accept our <a href="#" className="font-semibold text-ink-900 underline-offset-2 hover:underline">Privacy Policy</a> and <a href="#" className="font-semibold text-ink-900 underline-offset-2 hover:underline">Terms</a>.
                </label>
              </div>
            )}

            <div className="flex flex-col gap-3 pt-2">
              <button
                type="submit"
                disabled={loading}
                className="btn-sunrise w-full py-3.5 text-[14px] disabled:pointer-events-none disabled:opacity-70"
              >
                {loading && <Loader2 size={16} className="animate-spin" />}
                {mode === 'signup' ? 'Create account' : 'Log in'}
              </button>

              <button
                type="button"
                onClick={handleFreeTier}
                className="group flex w-full items-center justify-center gap-2 rounded-full border border-ink-900/10 bg-white/80 py-3.5 text-[14px] font-semibold text-ink-800 shadow-card transition-all hover:border-saffron-500/40 hover:bg-white"
              >
                <Sparkles size={15} className="text-saffron-500 transition-transform group-hover:rotate-12 group-hover:scale-110" />
                Try free — 2 messages, no sign-up
              </button>
            </div>
          </form>

          {/* Social Logins */}
          <div className="relative mt-8 flex items-center justify-center">
            <div className="absolute h-px w-full bg-ink-900/[0.08]" />
            <span className="relative bg-sand-100 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-ink-400">Or continue with</span>
          </div>

          <div className="mt-6 flex gap-3">
            <button type="button" disabled className="flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-ink-900/10 bg-white/50 py-3 text-[13px] font-medium text-ink-500 opacity-60">
              <svg className="h-4 w-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 24c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 21.53 7.7 24 12 24z" /><path fill="#FBBC05" d="M5.84 15.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V8.07H2.18C1.43 9.55 1 11.22 1 13s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill="#EA4335" d="M12 4.75c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.43 14.97 0 12 0 7.7 0 3.99 2.47 2.18 6.07l3.66 2.84c.87-2.6 3.3-4.16 6.16-4.16z" /></svg>
              Google
            </button>
            <button type="button" disabled className="flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-ink-900/10 bg-white/50 py-3 text-[13px] font-medium text-ink-500 opacity-60">
              <svg className="h-4 w-4" viewBox="0 0 21 21"><path fill="#f25022" d="M1 1h9v9H1z"/><path fill="#00a4ef" d="M11 1h9v9h-9z"/><path fill="#7fba00" d="M1 11h9v9H1z"/><path fill="#ffb900" d="M11 11h9v9h-9z"/></svg>
              Microsoft
            </button>
          </div>

          <div className="mt-8 text-center text-[13px] text-ink-500">
            {mode === 'signup' ? (
              <p>
                Already have an account?{' '}
                <button onClick={() => setMode('login')} className="font-semibold text-ink-900 transition-colors hover:text-saffron-600">Log in</button>
              </p>
            ) : (
              <p>
                Don't have an account?{' '}
                <button onClick={() => setMode('signup')} className="font-semibold text-ink-900 transition-colors hover:text-saffron-600">Sign up</button>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════════════════
   ShowcasePanel — cinematic left side (decorative only)
   ═══════════════════════════════════════════════════════════════════════════ */
const ShowcasePanel = () => {
  const [idx, setIdx] = useState(0);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 20 });
  const sy = useSpring(my, { stiffness: 60, damping: 20 });
  const farX = useTransform(sx, (v) => v * -10);
  const midX = useTransform(sx, (v) => v * -22);
  const nearX = useTransform(sx, (v) => v * -40);
  const cardX = useTransform(sx, (v) => v * 14);
  const cardY = useTransform(sy, (v) => v * 10);
  const bgX = useTransform(sx, (v) => v * 12);
  const bgY = useTransform(sy, (v) => v * 8);

  React.useEffect(() => {
    const t = setInterval(() => setIdx((i) => (i + 1) % DESTINATIONS.length), 5500);
    return () => clearInterval(t);
  }, []);

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    mx.set(((e.clientX - r.left) / r.width - 0.5) * 2);
    my.set(((e.clientY - r.top) / r.height - 0.5) * 2);
  };

  const d = DESTINATIONS[idx];

  return (
    <div
      onPointerMove={onMove}
      className="grain relative hidden overflow-hidden bg-ink-950 lg:flex lg:w-[54%] lg:flex-col"
    >
      {/* Photo slideshow */}
      <motion.div className="absolute -inset-6" style={{ x: bgX, y: bgY }}>
        {DESTINATIONS.map((dest, i) => (
          <motion.img
            key={dest.name}
            src={dest.img(1800)}
            alt=""
            className={`absolute inset-0 h-full w-full object-cover ${i === idx ? 'animate-ken-burns' : ''}`}
            initial={false}
            animate={{ opacity: i === idx ? 1 : 0 }}
            transition={{ duration: 1.4, ease: 'easeInOut' }}
            loading={i < 2 ? 'eager' : 'lazy'}
          />
        ))}
      </motion.div>
      <div className="absolute inset-0 bg-gradient-to-b from-ink-950/85 via-ink-950/30 to-ink-950/95" />
      <div className="absolute inset-0 bg-[radial-gradient(70%_50%_at_0%_30%,rgba(5,8,26,0.7),transparent)]" />
      <StarField count={36} className="h-1/3 opacity-60" />
      <FlightPath className="pointer-events-none absolute inset-x-0 top-[22%] h-[30%] w-full opacity-60" duration={10} />

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between p-10">
        <Link to="/"><Logo dark showTagline /></Link>
        <span className="glass-dark flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white/85">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-peacock-300" /> Guide online
        </span>
      </div>

      {/* Headline + live guide card */}
      <div className="relative z-10 flex flex-1 flex-col justify-center px-10 pb-40 xl:px-14">
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
          className="max-w-[520px] font-display text-[52px] font-light leading-[1.02] tracking-tight text-white xl:text-[60px]"
        >
          One conversation away from your <span className="italic text-gradient-saffron">dream trip.</span>
        </motion.h1>

        <motion.div style={{ x: cardX, y: cardY }} className="mt-10 w-full max-w-[440px]">
          <div className="relative rounded-[22px] p-px">
            <span className="conic-ring absolute inset-0 rounded-[22px] opacity-50" />
            <div className="glass-dark relative rounded-[21px] bg-ink-950/60 p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-peacock-300 to-peacock-600 shadow-glow-teal">
                    <Headphones size={17} className="text-ink-950" />
                  </span>
                  <div>
                    <div className="text-[14px] font-semibold text-white">Nura · Live guide</div>
                    <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-peacock-300">Narrating in Hinglish</div>
                  </div>
                </div>
                <VoiceBars bars={6} className="h-5 text-peacock-300" />
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={d.name}
                  initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -10, filter: 'blur(4px)' }}
                  transition={{ duration: 0.5 }}
                >
                  <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-marigold-400">
                    <MapPin size={12} /> {d.name}, {d.state}
                  </div>
                  <p className="text-[15px] leading-relaxed text-white/85">“{d.line}”</p>
                </motion.div>
              </AnimatePresence>
              <div className="mt-5 grid grid-cols-4 gap-2">
                {[
                  { icon: Plane, label: 'Flights' },
                  { icon: Building2, label: 'Stays' },
                  { icon: Rotate3d, label: '360°' },
                  { icon: Mic, label: 'Voice' },
                ].map((f) => (
                  <div key={f.label} className="flex flex-col items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.04] py-2.5 transition-colors hover:bg-white/[0.08]">
                    <f.icon size={15} className="text-marigold-400" />
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-white/70">{f.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>

        {/* slide dots */}
        <div className="mt-8 flex gap-1.5">
          {DESTINATIONS.map((dest, i) => (
            <button
              key={dest.name}
              onClick={() => setIdx(i)}
              aria-label={`Show ${dest.name}`}
              className={`h-1.5 rounded-full transition-all duration-500 ${i === idx ? 'w-8 bg-marigold-400' : 'w-1.5 bg-white/30 hover:bg-white/60'}`}
            />
          ))}
        </div>
      </div>

      <IndiaSkyline
        className="pointer-events-none absolute inset-x-[-60px] bottom-0 z-[5] h-[190px]"
        far="rgba(255,255,255,0.06)"
        mid="rgba(255,255,255,0.12)"
        near="rgba(5,8,26,0.95)"
        farStyle={{ x: farX }}
        midStyle={{ x: midX }}
        nearStyle={{ x: nearX }}
        draw
      />
    </div>
  );
};
