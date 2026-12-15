import React, { useEffect, useRef } from 'react';

/**
 * DotOrb — concentric rings of dots around a glowing core.
 * Reacts smoothly to the voice state and live audio level.
 *
 * state: idle | connecting | listening | thinking | speaking
 * level: () => number in 0..1 (read every frame, no re-render)
 */
const PALETTE = {
  idle:       [235, 192, 95],
  connecting: [235, 192, 95],
  listening:  [52, 190, 160],
  thinking:   [235, 192, 95],
  speaking:   [242, 210, 138],
};

const RINGS = 10;

export default function DotOrb({ state = 'idle', level, size = 340, onClick, label }) {
  const canvasRef = useRef(null);
  const stateRef = useRef(state);
  const levelRef = useRef(level);
  stateRef.current = state;
  levelRef.current = level;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf;
    let t = 0;
    let smooth = 0;
    const color = [...PALETTE.idle];
    const c = size / 2;
    const inner = size * 0.12;
    const outer = size * 0.48;

    const draw = () => {
      const s = stateRef.current;
      const target = PALETTE[s] || PALETTE.idle;
      for (let i = 0; i < 3; i++) color[i] += (target[i] - color[i]) * 0.06;

      const raw = Math.min(1, (levelRef.current?.() || 0) * 4);
      smooth += (raw - smooth) * (raw > smooth ? 0.35 : 0.08);

      const speed = s === 'thinking' ? 2.4 : s === 'connecting' ? 1.6 : 1;
      t += reduce ? 0 : 0.006 * speed;

      ctx.clearRect(0, 0, size, size);
      const [r, g, b] = color.map(Math.round);

      // soft core glow
      const glowR = inner * (2.6 + smooth * 1.6);
      const grad = ctx.createRadialGradient(c, c, 0, c, c, glowR);
      grad.addColorStop(0, `rgba(${r},${g},${b},${0.32 + smooth * 0.25})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c, c, glowR, 0, Math.PI * 2);
      ctx.fill();

      // dotted rings
      for (let k = 0; k < RINGS; k++) {
        const p = k / (RINGS - 1);
        const breathe = Math.sin(t * 2 + k * 0.6) * 1.2;
        const push = smooth * (6 + k * 1.4);
        const radius = inner * 1.6 + p * (outer - inner * 1.6) + breathe + push;
        const dots = Math.round(18 + radius * 0.42);
        const dir = k % 2 ? 1 : -1;
        const rot = t * dir * (0.25 + p * 0.15);
        const alpha = (1 - p) * 0.75 + 0.08;
        const dotR = 1.25 - p * 0.35;
        ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
        for (let d = 0; d < dots; d++) {
          const a = (d / dots) * Math.PI * 2 + rot;
          // speaking: a gentle travelling wave on the rings
          const wave = s === 'speaking' ? Math.sin(a * 5 + t * 8) * smooth * 4 : 0;
          const rr = radius + wave;
          ctx.beginPath();
          ctx.arc(c + Math.cos(a) * rr, c + Math.sin(a) * rr, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // thinking: a brighter arc sweeping round
      if (s === 'thinking' || s === 'connecting') {
        ctx.strokeStyle = `rgba(${r},${g},${b},0.55)`;
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const a0 = t * 3;
        ctx.arc(c, c, inner * 1.9, a0, a0 + Math.PI * 0.5);
        ctx.stroke();
      }

      // core
      const coreR = inner * (0.95 + smooth * 0.25 + Math.sin(t * 3) * 0.02);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.arc(c, c, coreR * 0.62, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label || 'Voice'}
      className="relative grid place-items-center rounded-full outline-none transition-transform duration-500 ease-out focus-visible:ring-2 focus-visible:ring-brass-400/60 active:scale-[0.98]"
      style={{ width: size, height: size }}
    >
      <canvas ref={canvasRef} style={{ width: size, height: size }} />
    </button>
  );
}
