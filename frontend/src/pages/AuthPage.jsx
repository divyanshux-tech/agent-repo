import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { SignIn, SignUp } from '@clerk/clerk-react';
import { Sparkles, MapPin, Mic, Rotate3d, ArrowLeft, Train, Building2, History, Loader2 } from 'lucide-react';
import { Logo } from '../components/brand/Logo';
import { DESTINATIONS } from '../components/brand/media';
import { useSmartAuth } from '../components/auth/AuthProvider';

/* Same "sage & lime" look as the homepage: a framed, slowly changing photograph on the left,
   Clerk's email sign-in / sign-up on sage paper on the right. */

// only same-site paths are allowed as a redirect target ("//evil.com" is a different site)
const safeNext = (raw) => (raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/chat');

const clerkLook = {
  elements: {
    rootBox: { width: '100%' },
    cardBox: { width: '100%', boxShadow: 'none' },
    card: { background: 'rgba(245,247,239,0.85)', border: '1px solid rgba(255,255,255,0.9)', boxShadow: 'none', padding: '28px 24px' },
    headerTitle: { display: 'none' },
    headerSubtitle: { display: 'none' },
    footer: { display: 'none' },
    formFieldInput: { borderRadius: '14px', paddingTop: '12px', paddingBottom: '12px' },
    formButtonPrimary: { backgroundColor: '#D7EE4E', color: '#0B1610', borderRadius: '999px', padding: '12px 0', fontSize: '14px', boxShadow: 'none' },
    socialButtonsBlockButton: { borderRadius: '999px' },
  },
};

export const AuthPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { configured, signedIn, loading } = useSmartAuth();

  const [mode, setMode] = useState(searchParams.get('mode') === 'login' ? 'login' : 'signup');
  const next = safeNext(searchParams.get('next'));

  useEffect(() => {
    setMode(searchParams.get('mode') === 'login' ? 'login' : 'signup');
  }, [searchParams]);

  // already signed in: nothing to do here
  useEffect(() => {
    if (signedIn) navigate(next, { replace: true });
  }, [signedIn, next, navigate]);

  return (
    <div className="flex min-h-screen bg-meadow-100 font-sans text-pine-900 selection:bg-zest-300/70">
      <ShowcasePanel />

      {/* ── Form ─────────────────────────────────────────────────────────── */}
      <div className="relative flex w-full flex-col overflow-y-auto lg:w-[46%]">
        <div className="flex items-center justify-between px-6 pt-6 lg:hidden">
          <Link to="/"><Logo size={30} /></Link>
        </div>

        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-6 py-10 sm:px-8">
          <Link to="/" className="group mb-10 hidden w-fit items-center gap-1.5 text-[13px] text-pine-500 transition-colors hover:text-pine-900 lg:flex">
            <ArrowLeft size={14} className="transition-transform group-hover:-translate-x-0.5" /> Back to home
          </Link>

          {/* Mode switch */}
          <div className="mb-9 grid grid-cols-2 rounded-full border border-white/90 bg-meadow-50/80 p-1">
            {[
              { key: 'signup', label: 'Sign up' },
              { key: 'login', label: 'Log in' },
            ].map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMode(m.key)}
                className={`relative rounded-full py-2.5 text-[13px] font-medium transition-colors ${mode === m.key ? 'text-white' : 'text-pine-500 hover:text-pine-900'}`}
              >
                {mode === m.key && (
                  <motion.span layoutId="auth-mode" className="absolute inset-0 rounded-full bg-pine-900" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />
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
              className="mb-6"
            >
              <h2 className="font-heading text-[38px] font-light leading-[1.02] tracking-[-0.045em] text-pine-900">
                {mode === 'signup' ? <>Begin your<br />journey.</> : <>Welcome<br />back.</>}
              </h2>
              <p className="mt-3 text-[14px] text-pine-500">
                {mode === 'signup'
                  ? 'Sign up with your email. Every chat and voice session is saved to your account, and the guide remembers your past trips.'
                  : 'Log in with your email to pick up your saved chats and voice sessions.'}
              </p>
            </motion.div>
          </AnimatePresence>

          {!configured ? (
            <div className="rounded-[22px] border border-amber-200 bg-amber-50/90 p-5 text-[13.5px] leading-relaxed text-amber-800">
              Sign-in isn't set up on this site yet (VITE_CLERK_PUBLISHABLE_KEY is missing). You can still try the guide as a guest.
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center py-16 text-pine-500"><Loader2 size={20} className="animate-spin" /></div>
          ) : mode === 'signup' ? (
            <SignUp routing="hash" signInUrl={`/auth?mode=login&next=${encodeURIComponent(next)}`}
              fallbackRedirectUrl={next} signInFallbackRedirectUrl={next} appearance={clerkLook} />
          ) : (
            <SignIn routing="hash" signUpUrl={`/auth?mode=signup&next=${encodeURIComponent(next)}`}
              fallbackRedirectUrl={next} signUpFallbackRedirectUrl={next} appearance={clerkLook} />
          )}

          <div className="mt-6 flex items-start gap-2.5 rounded-[20px] border border-white/90 bg-meadow-50/70 p-4 text-[12.5px] leading-relaxed text-pine-600">
            <History size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-pine-500" />
            <span>Anything you tried as a guest on this device moves into your account when you sign in.</span>
          </div>

          <button
            type="button"
            onClick={() => navigate('/chat')}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-pine-900/15 bg-white/60 py-3.5 text-[14px] text-pine-800 transition-colors hover:bg-white"
          >
            <Sparkles size={15} strokeWidth={1.75} className="text-pine-600" />
            Try free: 2 chat + 2 voice sessions, no sign-up
          </button>

          <div className="mt-8 text-center text-[13px] text-pine-500">
            {mode === 'signup' ? (
              <p>
                Already have an account?{' '}
                <button onClick={() => setMode('login')} className="text-pine-900 underline-offset-2 hover:underline">Log in</button>
              </p>
            ) : (
              <p>
                Don't have an account?{' '}
                <button onClick={() => setMode('signup')} className="text-pine-900 underline-offset-2 hover:underline">Sign up</button>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════════════════
   ShowcasePanel — a framed photograph that changes slowly (decorative only)
   ═══════════════════════════════════════════════════════════════════════════ */
const ShowcasePanel = () => {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setIdx((i) => (i + 1) % DESTINATIONS.length), 5500);
    return () => clearInterval(t);
  }, []);

  const d = DESTINATIONS[idx];

  return (
    <div className="hidden p-4 lg:flex lg:w-[54%]">
      <div className="relative flex w-full flex-col overflow-hidden rounded-[36px] bg-pine-900">
        {DESTINATIONS.map((dest, i) => (
          <motion.img
            key={dest.name}
            src={dest.img(1800)}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            initial={false}
            animate={{ opacity: i === idx ? 1 : 0, scale: i === idx ? 1.08 : 1 }}
            transition={{ opacity: { duration: 1.4, ease: 'easeInOut' }, scale: { duration: 7, ease: 'linear' } }}
            loading={i < 2 ? 'eager' : 'lazy'}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-b from-pine-950/50 via-pine-950/10 to-pine-950/80" />

        <div aria-hidden="true"
          className="wordmark-ghost pointer-events-none absolute inset-x-0 top-24 select-none text-center font-heading text-[13vw] font-semibold leading-[0.8] tracking-[-0.07em]">
          SAFAR
        </div>

        {/* top bar */}
        <div className="relative z-10 flex items-center justify-between p-8">
          <Link to="/"><Logo dark size={30} /></Link>
          <span className="frost flex items-center gap-2 rounded-full px-3 py-1.5 text-[11.5px] text-white/90">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-zest-400" /> Guide online
          </span>
        </div>

        <div className="relative z-10 mt-auto p-8 xl:p-10">
          <h1 className="max-w-[480px] font-heading text-[44px] font-light leading-[1] tracking-[-0.045em] text-white xl:text-[54px]">
            One conversation away from your <span className="text-zest-300">next trip.</span>
          </h1>

          {/* the guide's line for the place on screen */}
          <div className="frost-dark mt-8 max-w-[440px] rounded-[24px] p-5 text-white">
            <AnimatePresence mode="wait">
              <motion.div
                key={d.name}
                initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -10, filter: 'blur(4px)' }}
                transition={{ duration: 0.5 }}
              >
                <div className="mb-2 flex items-center gap-1.5 text-[12px] text-zest-300">
                  <MapPin size={12} /> {d.name}, {d.state}
                </div>
                <p className="text-[14.5px] leading-relaxed text-white/85">“{d.line}”</p>
              </motion.div>
            </AnimatePresence>
            <div className="mt-5 flex flex-wrap gap-2">
              {[
                { icon: Rotate3d, label: '360° views' },
                { icon: Mic, label: 'Voice' },
                { icon: Train, label: 'Trains' },
                { icon: Building2, label: 'Stays' },
              ].map((f) => (
                <span key={f.label} className="flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-[11.5px] text-white/75">
                  <f.icon size={12} strokeWidth={1.75} /> {f.label}
                </span>
              ))}
            </div>
          </div>

          {/* slide dots */}
          <div className="mt-7 flex gap-1.5">
            {DESTINATIONS.map((dest, i) => (
              <button
                key={dest.name}
                onClick={() => setIdx(i)}
                aria-label={`Show ${dest.name}`}
                className={`h-1 rounded-full transition-all duration-500 ${i === idx ? 'w-8 bg-zest-400' : 'w-1.5 bg-white/40 hover:bg-white/70'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
