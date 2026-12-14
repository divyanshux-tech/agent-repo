import React, { useId } from 'react';
import { cn } from '../../utils/cn';

/**
 * NuraTravel mark — a compass rose whose north point blooms into a lotus petal.
 */
export const LogoMark = ({ size = 36, className }) => {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`lg-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFB627" />
          <stop offset="50%" stopColor="#FF8A3D" />
          <stop offset="100%" stopColor="#E0457B" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#lg-${id})`} />
      <circle cx="20" cy="20" r="11.5" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1" />
      {/* lotus petal north */}
      <path d="M20 6.5c3.2 3.6 3.6 8.2 0 12.5-3.6-4.3-3.2-8.9 0-12.5z" fill="#fff" />
      {/* compass points */}
      <path d="M20 21l1.6 11.5L20 34l-1.6-1.5z" fill="#fff" fillOpacity="0.75" />
      <path d="M21 20l11.5-1.6L34 20l-1.5 1.6z" fill="#fff" fillOpacity="0.55" />
      <path d="M19 20L7.5 21.6 6 20l1.5-1.6z" fill="#fff" fillOpacity="0.55" />
      <circle cx="20" cy="20" r="2.2" fill="#fff" />
    </svg>
  );
};

export const Logo = ({ dark = false, size = 36, className, showTagline = false }) => (
  <div className={cn('flex items-center gap-2.5 select-none', className)}>
    <LogoMark size={size} className="shrink-0 drop-shadow-[0_6px_14px_rgba(239,108,30,0.35)]" />
    <div className="leading-none">
      <div className={cn('font-display text-[18px] font-semibold tracking-tight', dark ? 'text-white' : 'text-ink-900')}>
        Nura<span className="text-gradient-saffron">Travel</span>
      </div>
      {showTagline && (
        <div className={cn('mt-1 text-[10px] font-semibold uppercase tracking-[0.24em]', dark ? 'text-white/50' : 'text-ink-400')}>
          India, narrated live
        </div>
      )}
    </div>
  </div>
);
