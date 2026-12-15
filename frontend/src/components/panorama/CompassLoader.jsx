import React from 'react';

/* CompassLoader — a slowly turning compass ring while a panorama is fetched.
   Shows real progress when it is known (a route line that fills), otherwise three pulsing dots. */
export default function CompassLoader({ label = 'Unrolling the panorama', detail, sub, pct, size = 96, className = '' }) {
  const known = Number.isFinite(pct);
  const p = known ? Math.max(0, Math.min(100, Math.round(pct))) : 0;
  return (
    <div className={`flex flex-col items-center text-center ${className}`} role="status" aria-live="polite">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
          <circle cx="50" cy="50" r="34" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" strokeDasharray="2 7" />
          {[0, 90, 180, 270].map((a) => (
            <line key={a} x1="50" y1="2" x2="50" y2="9" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" transform={`rotate(${a} 50 50)`} />
          ))}
          <text x="50" y="21" textAnchor="middle" fontSize="7" fill="#D7EE4E" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight="600">N</text>
        </svg>
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full animate-spin" style={{ animationDuration: '4.5s', animationTimingFunction: 'linear' }} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="none" stroke="#D7EE4E" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="52 237" />
          <circle cx="50" cy="4" r="2.6" fill="#D7EE4E" />
        </svg>
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full animate-spin" style={{ animationDuration: '14s', animationDirection: 'reverse' }} aria-hidden="true">
          <path d="M50 30 L54 50 L50 70 L46 50 Z" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1" />
          <path d="M50 30 L54 50 L46 50 Z" fill="#D7EE4E" opacity="0.85" />
        </svg>
        <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_12px_rgba(215,238,78,0.9)]" />
      </div>
      <p className="mt-6 font-heading text-[19px] font-semibold leading-tight tracking-tight text-white">{label}</p>
      {detail && <p className="mt-2 text-[10.5px] font-medium uppercase tracking-[0.22em] text-white/55">{detail}</p>}
      {known ? (
        <div className="mt-5 w-56">
          <div className="relative h-px w-full bg-white/15" style={{ backgroundImage: 'repeating-linear-gradient(90deg, rgba(255,255,255,.35) 0 4px, transparent 4px 9px)' }}>
            <div className="absolute inset-y-0 left-0 bg-zest-400 transition-[width] duration-300" style={{ width: `${p}%` }} />
            <span className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zest-400 transition-[left] duration-300" style={{ left: `${p}%` }} />
          </div>
          <p className="mt-2 tabular-nums text-[11px] text-white/60">{p}%</p>
        </div>
      ) : (
        <div className="mt-5 flex gap-1.5">
          {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-pulse rounded-full bg-zest-400" style={{ animationDelay: `${i * 0.2}s` }} />)}
        </div>
      )}
      {sub && <p className="mt-3 text-[10.5px] uppercase tracking-[0.2em] text-white/40">{sub}</p>}
    </div>
  );
}
