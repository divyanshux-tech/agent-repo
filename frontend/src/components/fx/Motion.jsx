import React, { useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { cn } from '../../utils/cn';

/** Fade/slide content in as it scrolls into view. */
export const Reveal = ({ children, delay = 0, y = 28, className, once = true, as = 'div' }) => {
  const Comp = motion[as] || motion.div;
  return (
    <Comp
      className={className}
      initial={{ opacity: 0, y, filter: 'blur(6px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once, margin: '-80px' }}
      transition={{ duration: 0.8, delay, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </Comp>
  );
};

/** Staggered word-by-word headline reveal. */
export const SplitWords = ({ text, className, delay = 0, wordClassName }) => (
  <span className={cn('inline', className)}>
    {text.split(' ').map((w, i) => (
      <span key={i} className="inline-block overflow-hidden align-bottom pb-[0.08em]">
        <motion.span
          className={cn('inline-block', wordClassName)}
          initial={{ y: '110%' }}
          whileInView={{ y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, delay: delay + i * 0.06, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {w}&nbsp;
        </motion.span>
      </span>
    ))}
  </span>
);

/** 3D tilt with a moving glare highlight, follows the pointer. */
export const TiltCard = ({ children, className, max = 10, glare = true, ...props }) => {
  const ref = useRef(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rx = useSpring(useTransform(my, [0, 1], [max, -max]), { stiffness: 200, damping: 20 });
  const ry = useSpring(useTransform(mx, [0, 1], [-max, max]), { stiffness: 200, damping: 20 });
  const gx = useTransform(mx, [0, 1], ['0%', '100%']);
  const gy = useTransform(my, [0, 1], ['0%', '100%']);
  const glareBg = useTransform([gx, gy], ([a, b]) =>
    `radial-gradient(circle at ${a} ${b}, rgba(255,255,255,0.35), transparent 55%)`);

  const onMove = (e) => {
    const r = ref.current.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width);
    my.set((e.clientY - r.top) / r.height);
  };
  const reset = () => { mx.set(0.5); my.set(0.5); };

  return (
    <motion.div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={reset}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900, transformStyle: 'preserve-3d' }}
      className={cn('relative', className)}
      {...props}
    >
      {children}
      {glare && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 mix-blend-soft-light transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: glareBg }}
        />
      )}
    </motion.div>
  );
};

/** Element that is gently pulled toward the cursor. */
export const Magnetic = ({ children, strength = 0.3, className }) => {
  const ref = useRef(null);
  const x = useSpring(0, { stiffness: 250, damping: 18 });
  const y = useSpring(0, { stiffness: 250, damping: 18 });
  const onMove = (e) => {
    const r = ref.current.getBoundingClientRect();
    x.set((e.clientX - (r.left + r.width / 2)) * strength);
    y.set((e.clientY - (r.top + r.height / 2)) * strength);
  };
  const reset = () => { x.set(0); y.set(0); };
  return (
    <motion.div ref={ref} onPointerMove={onMove} onPointerLeave={reset} style={{ x, y }} className={cn('inline-block', className)}>
      {children}
    </motion.div>
  );
};

/** Animated equalizer bars — the visual signature of "voice" across the app. */
export const VoiceBars = ({ bars = 5, className, barClassName, active = true }) => (
  <div className={cn('flex items-center gap-[3px]', className)} aria-hidden="true">
    {Array.from({ length: bars }).map((_, i) => (
      <span
        key={i}
        className={cn('block w-[3px] rounded-full bg-current origin-center', active ? 'animate-eq' : 'scale-y-[0.3]', barClassName)}
        style={{ height: '100%', animationDelay: `${(i * 0.13) % 0.9}s`, animationDuration: `${0.8 + (i % 3) * 0.2}s` }}
      />
    ))}
  </div>
);

/** Twinkling star field for night-sky surfaces. Deterministic positions. */
export const StarField = ({ count = 60, className }) => {
  const stars = React.useMemo(() => Array.from({ length: count }, (_, i) => {
    const r = (n) => {
      const s = Math.sin(i * 9301 + n * 49297) * 233280;
      return s - Math.floor(s);
    };
    return { left: r(1) * 100, top: r(2) * 100, size: 1 + r(3) * 1.8, delay: r(4) * 4, dur: 2 + r(5) * 4 };
  }), [count]);
  return (
    <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden="true">
      {stars.map((s, i) => (
        <span
          key={i}
          className="absolute rounded-full bg-white animate-twinkle"
          style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s`, animationDuration: `${s.dur}s` }}
        />
      ))}
    </div>
  );
};
