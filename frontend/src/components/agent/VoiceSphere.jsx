import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, Sparkles } from 'lucide-react';
import { StarField, VoiceBars } from '../fx/Motion';

/**
 * VoiceSphere — the live agent orb
 *
 * Props:
 *   state        : 'IDLE' | 'LISTENING' | 'PROCESSING' | 'SPEAKING'
 *   onStart      : () => void — called when user taps Start
 *   onEndCall    : () => void — called when user taps End
 *   transcript   : string — current live transcript (interim or final)
 *   agentText    : string — what the agent is currently saying
 *   isConnected  : boolean
 */

// Visual palette per state — peacock for listening, saffron for thinking, marigold/rani for speaking
const PALETTE = {
  IDLE:       { core: ['#7B84A6', '#2A3768', '#0A1029'], glow: '123,132,166', waves: ['rgba(255,255,255,0.45)', 'rgba(94,234,212,0.35)', 'rgba(255,182,39,0.25)'] },
  LISTENING:  { core: ['#5EEAD4', '#14B8A6', '#1C2650'], glow: '45,212,191',  waves: ['rgba(255,255,255,0.7)', 'rgba(94,234,212,0.7)', 'rgba(20,184,166,0.6)'] },
  PROCESSING: { core: ['#FFC94D', '#FF8A3D', '#C02F65'], glow: '255,138,61',  waves: ['rgba(255,255,255,0.6)', 'rgba(255,201,77,0.6)', 'rgba(224,69,123,0.5)'] },
  SPEAKING:   { core: ['#FFDB80', '#F0679A', '#2A3768'], glow: '240,103,154', waves: ['rgba(255,255,255,0.75)', 'rgba(255,219,128,0.7)', 'rgba(240,103,154,0.6)'] },
};

export const VoiceSphere = ({
  state = 'IDLE',
  onStart,
  onEndCall,
  transcript = '',
  agentText = '',
  isConnected = false,
  reasoningState = ''
}) => {
  const canvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const wavePhaseRef = useRef(0);
  const pal = PALETTE[state] || PALETTE.IDLE;

  // ── Canvas waveform animation ────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    const draw = () => {
      ctx.clearRect(0, 0, W, H);

      const amplitude = state === 'LISTENING' ? 22 : state === 'SPEAKING' ? 30 : state === 'PROCESSING' ? 12 : 5;
      const speed = state === 'SPEAKING' ? 0.08 : state === 'LISTENING' ? 0.055 : 0.02;
      wavePhaseRef.current += speed;

      pal.waves.forEach((color, wi) => {
        const offset = (Math.PI * 2 * wi) / 3;
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = wi === 0 ? 2.2 : 1.6;
        for (let x = 0; x < W; x++) {
          // taper the wave toward the sphere's edges for a 3D feel
          const taper = Math.sin((x / W) * Math.PI);
          const y = H / 2 + Math.sin((x / W) * Math.PI * (3 + wi) + wavePhaseRef.current * (1 + wi * 0.25) + offset) * amplitude * taper;
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      animFrameRef.current = requestAnimationFrame(draw);
    };

    draw();
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [state, pal]);

  // ── Sphere scale based on state ──────────────────────────────────────────
  const sphereScale =
    state === 'LISTENING'   ? [1, 1.05, 1] :
    state === 'SPEAKING'    ? [1, 1.09, 0.98, 1.06, 1] :
    state === 'PROCESSING'  ? [1, 0.97, 1] : [1, 1.015, 1];

  const pulseDuration =
    state === 'SPEAKING' ? 1.1 :
    state === 'LISTENING' ? 1.6 :
    state === 'PROCESSING' ? 0.9 : 5;

  const stateLabel =
    state === 'IDLE'       ? (isConnected ? 'Tap to speak' : 'Ready when you are') :
    state === 'LISTENING'  ? 'Listening…' :
    state === 'PROCESSING' ? 'Thinking…' :
    state === 'SPEAKING'   ? 'Nura is speaking' : '';

  const notStarted = !isConnected && state === 'IDLE';

  return (
    <div className="relative flex h-full w-full select-none flex-col items-center justify-center overflow-hidden bg-night-gradient">
      <StarField count={55} className="opacity-70" />
      <div className="bg-jaali-light pointer-events-none absolute inset-0 opacity-50" />

      {/* ── Ambient aurora tinted by state ─────────────────────────────── */}
      <motion.div
        className="pointer-events-none absolute h-[620px] w-[620px] rounded-full"
        animate={{
          background: `radial-gradient(circle, rgba(${pal.glow},0.22) 0%, rgba(${pal.glow},0.06) 40%, transparent 70%)`,
          scale: [1, 1.12, 1],
        }}
        transition={{ background: { duration: 0.8 }, scale: { duration: 6, repeat: Infinity, ease: 'easeInOut' } }}
      />

      {/* ── Status pill ───────────────────────────────────────────────── */}
      <div className="absolute left-1/2 top-6 z-10 -translate-x-1/2">
        <div className="glass-dark flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/80">
          <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? 'bg-peacock-300 shadow-[0_0_8px_#5EEAD4]' : 'bg-white/40'} ${isConnected ? 'animate-pulse' : ''}`} />
          {isConnected ? 'Live voice session' : 'Voice agent'}
        </div>
      </div>

      {/* ── Orb container ─────────────────────────────────────────────── */}
      <div className="relative flex h-[300px] w-[300px] items-center justify-center md:h-[360px] md:w-[360px]">

        {/* Listening: ripple rings */}
        <AnimatePresence>
          {state === 'LISTENING' && [0, 1, 2].map((r) => (
            <motion.span
              key={`ring-${r}`}
              className="absolute inset-[30px] rounded-full border"
              style={{ borderColor: `rgba(${pal.glow},0.5)` }}
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: [0.9, 1.45], opacity: [0.7, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 2.2, repeat: Infinity, delay: r * 0.7, ease: 'easeOut' }}
            />
          ))}
        </AnimatePresence>

        {/* Rotating conic halo */}
        <div className="conic-ring absolute inset-[14px] rounded-full opacity-70 blur-2xl" />
        <motion.div
          className="absolute inset-[22px] rounded-full"
          animate={{ boxShadow: `0 0 80px 10px rgba(${pal.glow},0.35)` }}
          transition={{ duration: 0.8 }}
        />

        {/* Speaking: orbiting sparks */}
        <AnimatePresence>
          {state === 'SPEAKING' && (
            <motion.div
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, rotate: 360 }}
              exit={{ opacity: 0 }}
              transition={{ rotate: { duration: 8, repeat: Infinity, ease: 'linear' }, opacity: { duration: 0.4 } }}
            >
              {[0, 72, 144, 216, 288].map((deg, i) => (
                <span
                  key={deg}
                  className="absolute left-1/2 top-1/2 rounded-full bg-marigold-300"
                  style={{
                    width: i % 2 ? 4 : 6, height: i % 2 ? 4 : 6,
                    transform: `rotate(${deg}deg) translate(${i % 2 ? 160 : 150}px)`,
                    boxShadow: '0 0 12px 2px rgba(255,201,77,0.8)',
                  }}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Processing: scanning arc */}
        <AnimatePresence>
          {state === 'PROCESSING' && (
            <motion.svg
              viewBox="0 0 100 100"
              className="absolute inset-[18px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, rotate: 360 }}
              exit={{ opacity: 0 }}
              transition={{ rotate: { duration: 1.4, repeat: Infinity, ease: 'linear' }, opacity: { duration: 0.3 } }}
            >
              <defs>
                <linearGradient id="scan" x1="0" x2="1">
                  <stop offset="0%" stopColor="#FFC94D" stopOpacity="0" />
                  <stop offset="100%" stopColor="#FFC94D" />
                </linearGradient>
              </defs>
              <circle cx="50" cy="50" r="48" fill="none" stroke="url(#scan)" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="90 300" />
            </motion.svg>
          )}
        </AnimatePresence>

        {/* Main sphere */}
        <motion.div
          className={`relative h-[240px] w-[240px] overflow-hidden rounded-full md:h-[290px] md:w-[290px] ${notStarted ? 'cursor-pointer' : ''}`}
          onClick={notStarted ? onStart : undefined}
          animate={{
            scale: sphereScale,
            background: `radial-gradient(circle at 32% 28%, ${pal.core[0]} 0%, ${pal.core[1]} 45%, ${pal.core[2]} 100%)`,
          }}
          transition={{
            scale: { duration: pulseDuration, repeat: Infinity, ease: 'easeInOut' },
            background: { duration: 0.9, ease: 'easeInOut' },
          }}
          whileHover={notStarted ? { scale: 1.04 } : undefined}
          whileTap={notStarted ? { scale: 0.97 } : undefined}
          style={{
            boxShadow: 'inset -24px -30px 70px rgba(0,0,0,0.45), inset 24px 24px 60px rgba(255,255,255,0.28)',
          }}
        >
          {/* Inner aurora blobs */}
          <motion.div
            className="absolute -left-1/4 top-1/4 h-3/4 w-3/4 rounded-full blur-2xl"
            style={{ background: `radial-gradient(circle, ${pal.core[0]}AA, transparent 70%)` }}
            animate={{ x: [0, 40, 0], y: [0, -20, 0] }}
            transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.div
            className="absolute -right-1/4 bottom-0 h-2/3 w-2/3 rounded-full blur-2xl"
            style={{ background: 'radial-gradient(circle, rgba(224,69,123,0.45), transparent 70%)' }}
            animate={{ x: [0, -30, 0], y: [0, 20, 0] }}
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
          />

          {/* Waveform overlay */}
          <canvas
            ref={canvasRef}
            width={320}
            height={320}
            className="absolute inset-0 h-full w-full"
            style={{ mixBlendMode: 'screen', opacity: state === 'IDLE' ? 0.5 : 0.95 }}
          />

          {/* Specular highlight */}
          <div className="pointer-events-none absolute left-[16%] top-[10%] h-[28%] w-[42%] rotate-[-20deg] rounded-full bg-white/35 blur-xl" />

          {/* Grain texture */}
          <div
            className="absolute inset-0 rounded-full"
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
              opacity: 0.14,
              mixBlendMode: 'overlay',
            }}
          />

          {/* START overlay — shown before connection */}
          <AnimatePresence>
            {notStarted && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, scale: 1.1 }}
                className="absolute inset-0 flex flex-col items-center justify-center bg-ink-950/25 backdrop-blur-[1px]"
              >
                <motion.div
                  className="mb-3 flex h-16 w-16 items-center justify-center rounded-full border border-white/60 bg-white/20 shadow-[0_0_30px_rgba(255,255,255,0.35)]"
                  animate={{ scale: [1, 1.08, 1] }}
                  transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <Mic size={26} className="text-white" />
                </motion.div>
                <span className="text-[14px] font-semibold tracking-wide text-white drop-shadow">
                  Tap to start talking
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* ── State label ───────────────────────────────────────────────── */}
      <div className="relative z-10 mt-10 flex flex-col items-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={stateLabel}
            initial={{ opacity: 0, y: 6, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
            transition={{ duration: 0.3 }}
            className="flex items-center gap-3"
          >
            {(state === 'LISTENING' || state === 'SPEAKING') && (
              <VoiceBars bars={5} className="h-4" barClassName={state === 'LISTENING' ? 'bg-peacock-300' : 'bg-marigold-300'} />
            )}
            <span className="font-display text-[22px] font-light italic tracking-wide text-white">{stateLabel}</span>
            {(state === 'LISTENING' || state === 'SPEAKING') && (
              <VoiceBars bars={5} className="h-4" barClassName={state === 'LISTENING' ? 'bg-peacock-300' : 'bg-marigold-300'} />
            )}
          </motion.div>
        </AnimatePresence>
        {notStarted && (
          <p className="mt-2 text-[13px] text-white/45">Speak in Hindi, Hinglish or English</p>
        )}
      </div>

      {/* ── Dynamic Reasoning UI ───────────────────────────────────────── */}
      <AnimatePresence>
        {state === 'PROCESSING' && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="relative z-10 mt-5 max-w-[340px] rounded-2xl p-px"
          >
            <span className="conic-ring absolute inset-0 rounded-2xl opacity-60" />
            <div className="relative flex flex-col items-center gap-1.5 rounded-[15px] bg-ink-900/90 px-5 py-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <Sparkles size={14} className="animate-pulse text-marigold-400" />
                <span className="text-[13px] font-semibold text-gradient-saffron">
                  Planning your journey
                </span>
              </div>
              {reasoningState && (
                <motion.div
                  key={reasoningState}
                  initial={{ opacity: 0, x: -5 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="text-center text-[12px] font-medium leading-relaxed text-white/65"
                >
                  {reasoningState}
                </motion.div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
