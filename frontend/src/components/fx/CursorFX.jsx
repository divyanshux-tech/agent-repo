import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';

/**
 * CursorFX — global pointer effects
 *  • A soft follower ring that grows over interactive elements
 *  • A marigold-petal burst on every click (canvas, GPU-cheap)
 * Disabled on touch devices and for users who prefer reduced motion.
 * Pure decoration: pointer-events are always off.
 */
const COLORS = ['#FFB627', '#FF8A3D', '#E0457B', '#2DD4BF', '#FFDB80'];

export const CursorFX = () => {
  const [enabled, setEnabled] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [visible, setVisible] = useState(false);
  const canvasRef = useRef(null);
  const particles = useRef([]);
  const raf = useRef(null);

  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const sx = useSpring(x, { stiffness: 500, damping: 40, mass: 0.6 });
  const sy = useSpring(y, { stiffness: 500, damping: 40, mass: 0.6 });

  useEffect(() => {
    const fine = window.matchMedia('(pointer: fine)').matches;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setEnabled(fine && !calm);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const loop = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      particles.current = particles.current.filter((p) => p.life > 0);
      for (const p of particles.current) {
        p.life -= 1;
        p.vy += 0.06;          // gentle gravity
        p.vx *= 0.97;
        p.vy *= 0.97;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        const a = Math.max(0, p.life / p.max);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.c;
        if (p.kind === 'petal') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.s * 1.6, p.s * 0.7, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.s * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      raf.current = particles.current.length ? requestAnimationFrame(loop) : null;
    };

    const burst = (cx, cy) => {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n + Math.random() * 0.4;
        const sp = 2 + Math.random() * 3.2;
        const max = 40 + Math.random() * 22;
        particles.current.push({
          x: cx, y: cy,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 1,
          s: 2 + Math.random() * 2.6,
          c: COLORS[i % COLORS.length],
          rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
          life: max, max, kind: i % 3 === 0 ? 'dot' : 'petal',
        });
      }
      if (!raf.current) raf.current = requestAnimationFrame(loop);
    };

    const isInteractive = (el) =>
      !!el?.closest?.('a, button, [role="button"], input, textarea, select, summary, label, [data-cursor="hover"]');

    const onMove = (e) => {
      x.set(e.clientX);
      y.set(e.clientY);
      setVisible(true);
      setHovering(isInteractive(e.target));
    };
    const onDown = (e) => { setPressed(true); burst(e.clientX, e.clientY); };
    const onUp = () => setPressed(false);
    const onLeave = () => setVisible(false);

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointerleave', onLeave);
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [enabled, x, y]);

  if (!enabled) return null;

  return (
    <>
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-[9999]" aria-hidden="true" />
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[9998] rounded-full"
        style={{
          x: sx, y: sy,
          translateX: '-50%', translateY: '-50%',
          mixBlendMode: 'difference',
        }}
        animate={{
          width: hovering ? 44 : 22,
          height: hovering ? 44 : 22,
          opacity: visible ? 1 : 0,
          scale: pressed ? 0.75 : 1,
          backgroundColor: hovering ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0)',
        }}
        transition={{ type: 'spring', stiffness: 400, damping: 28 }}
      >
        <div className="h-full w-full rounded-full border-[1.5px] border-white" />
      </motion.div>
    </>
  );
};
