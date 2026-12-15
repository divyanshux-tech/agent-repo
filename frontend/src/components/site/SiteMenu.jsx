import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Sparkles, ListChecks, MessageSquare, Compass, MapPinned, Gem, Rotate3d, Map as MapIcon, ShieldAlert, BookImage, Mic,
  LayoutGrid, ArrowUpRight, Upload,
} from 'lucide-react';
import { cn } from '../../utils/cn';

/* Navigation for every public page.
   INLINE links sit in the bar (more of them as the screen widens); everything else lives behind "More",
   a compact panel anchored under the button, grouped Plan / Explore / Travel smart. */
export const MENU = [
  { title: 'Plan', items: [
    { to: '/plan-trip', label: 'Plan a trip', desc: 'Day-by-day itinerary in five steps', icon: Sparkles },
    { to: '/checklist', label: 'Trip checklist', desc: 'Pack for the place, with weights', icon: ListChecks },
    { to: '/chat', label: 'Chat with Safar', desc: 'Flights, trains, stays, budgets', icon: MessageSquare },
  ] },
  { title: 'Explore', items: [
    { to: '/things-to-do', label: 'Things to do', desc: 'Sights by interest and season', icon: Compass },
    { to: '/destinations', label: 'Destinations', desc: 'Where to go, and when', icon: MapPinned },
    { to: '/hidden-gems', label: 'Hidden gems', desc: 'Quiet places travellers love', icon: Gem },
    { to: '/360', label: '360° tours', desc: 'VR tours, street view, orbit', icon: Rotate3d },
    { to: '/local-insights', label: 'Local insights', desc: 'ATMs, food, routes on a map', icon: MapIcon },
  ] },
  { title: 'Travel smart', items: [
    { to: '/safety', label: 'Safety & SOS', desc: 'Helplines and trusted contacts', icon: ShieldAlert },
    { to: '/safarnama', label: 'Safarnama', desc: 'Trip photos into a story reel', icon: BookImage },
    { to: '/voice-agent', label: 'Voice', desc: 'Talk in Hindi, Hinglish, English', icon: Mic },
    { to: '/features', label: 'Features', desc: 'Everything Safar can do', icon: LayoutGrid },
  ] },
];
export const MENU_FLAT = MENU.flatMap((g) => g.items).filter((i) => i.to !== '/chat');

/* which links sit in the bar, and from which screen width */
export const INLINE = [
  { to: '/plan-trip', from: 'lg' },
  { to: '/things-to-do', from: 'lg' },
  { to: '/hidden-gems', from: 'lg' },
  { to: '/360', from: 'xl' },
  { to: '/local-insights', from: 'xl' },
  { to: '/safety', from: '2xl' },
  { to: '/destinations', from: '2xl' },
];
const SHOW = { lg: 'hidden lg:block', xl: 'hidden xl:block', '2xl': 'hidden 2xl:block' };
const HIDE = { lg: 'lg:hidden', xl: 'xl:hidden', '2xl': '2xl:hidden' };
export const PRIMARY = INLINE.map((i) => i.to);
const byTo = Object.fromEntries(MENU.flatMap((g) => g.items).map((i) => [i.to, i]));

export const useIsOn = () => {
  const { pathname } = useLocation();
  return (to) => pathname === to || pathname.startsWith(`${to}/`);
};

/* the inline links; `light` for the clear glass bar over the homepage photo */
export function InlineLinks({ light = false }) {
  const isOn = useIsOn();
  return INLINE.map(({ to, from }) => {
    const it = byTo[to];
    const on = isOn(to);
    return (
      <Link key={to} to={to} aria-current={on ? 'page' : undefined}
        className={cn(SHOW[from], 'whitespace-nowrap rounded-full px-3 py-2 text-[13.5px] transition-colors',
          light ? (on ? 'bg-white/20 text-white' : 'text-white/85 hover:bg-white/10 hover:text-white')
            : (on ? 'bg-white text-pine-950 shadow-sm' : 'text-pine-600 hover:bg-white hover:text-pine-900'))}>
        {it.label}
      </Link>
    );
  });
}

/* "More": a panel anchored under its button. Shows only what the bar is not already showing. */
export function MoreMenu({ open, onClose, anchorRef }) {
  const isOn = useIsOn();
  const { pathname } = useLocation();
  const [pos, setPos] = useState({ top: 80, right: 16 });

  useEffect(() => { onClose(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 10, right: Math.max(12, window.innerWidth - r.right) });
    };
    place();
    const onKey = (e) => e.key === 'Escape' && onClose();
    const onDown = (e) => {
      if (anchorRef.current?.contains(e.target) || e.target.closest?.('[data-more-menu]')) return;
      onClose();
    };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('resize', place); window.removeEventListener('scroll', place);
      window.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown);
    };
  }, [open, onClose, anchorRef]);

  const inlineFrom = Object.fromEntries(INLINE.map((i) => [i.to, i.from]));
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div data-more-menu role="dialog" aria-label="More pages"
          initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.98 }}
          transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
          style={{ top: pos.top, right: pos.right, transformOrigin: 'top right' }}
          className="fixed z-[60] max-h-[calc(100svh-110px)] w-[min(620px,calc(100vw-24px))] overflow-y-auto rounded-[24px] border border-pine-900/10 bg-meadow-50 p-2.5 text-pine-900 shadow-[0_24px_70px_-24px_rgba(11,22,16,0.5)]">
          <div className="grid gap-x-1 sm:grid-cols-2">
            {MENU.map((g) => (
              <React.Fragment key={g.title}>
                <p className={cn('col-span-full px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-pine-500',
                  // a group whose every page is already in the bar loses its heading at that width
                  g.items.every((it) => inlineFrom[it.to])
                    && HIDE[['lg', 'xl', '2xl'].find((bp, k, all) => g.items.every((it) => all.indexOf(inlineFrom[it.to]) <= k))])}>{g.title}</p>
                {g.items.map((it) => {
                  const on = isOn(it.to);
                  const from = inlineFrom[it.to];
                  return (
                    <Link key={it.to} to={it.to} onClick={onClose} aria-current={on ? 'page' : undefined}
                      className={cn('group flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors', from && HIDE[from],
                        on ? 'bg-pine-900 text-white' : 'hover:bg-white')}>
                      <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors',
                        on ? 'bg-zest-400 text-pine-950' : 'bg-white text-pine-700 group-hover:bg-zest-300 group-hover:text-pine-950')}>
                        <it.icon size={16} strokeWidth={1.8} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-medium leading-tight tracking-[-0.01em]">{it.label}</span>
                        <span className={cn('block truncate text-[12px] font-light', on ? 'text-white/60' : 'text-pine-500')}>{it.desc}</span>
                      </span>
                    </Link>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-pine-900 px-4 py-3 text-white">
            <Mic size={16} className="text-zest-300" />
            <p className="min-w-0 flex-1 text-[13px] font-light text-white/80">“Mujhe Hampi dikhao, phir 3 din ka plan banao.”</p>
            <Link to="/voice" onClick={onClose} className="btn-zest py-1 pl-3.5 pr-1 text-[12.5px] font-medium">Talk to Safar <span className="arrow-dot h-6 w-6"><ArrowUpRight size={13} /></span></Link>
            <Link to="/hidden-gems/share" onClick={onClose} className="flex items-center gap-1.5 rounded-full border border-white/20 px-3 py-1.5 text-[12px] text-white/85 hover:bg-white/10"><Upload size={12} />Share a gem</Link>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
