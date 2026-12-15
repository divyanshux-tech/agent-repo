import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Sparkles, ListChecks, MessageSquare, Compass, MapPinned, Gem, Rotate3d, Map as MapIcon, ShieldAlert, BookImage, Mic, LayoutGrid,
  ArrowUpRight, Upload,
} from 'lucide-react';
import { IMG } from '../brand/media';
import { cn } from '../../utils/cn';

/* The site menu, grouped the way people think about a trip: plan it, explore it, travel smart.
   One source for the page header, the homepage nav and the footer. */
export const MENU = [
  { title: 'Plan', items: [
    { to: '/plan-trip', label: 'Plan a trip', desc: 'A day-by-day itinerary in five steps', icon: Sparkles },
    { to: '/checklist', label: 'Trip checklist', desc: 'Pack for the place, with weights', icon: ListChecks },
    { to: '/chat', label: 'Chat with Safar', desc: 'Flights, trains, stays and budgets', icon: MessageSquare },
  ] },
  { title: 'Explore', items: [
    { to: '/things-to-do', label: 'Things to do', desc: 'Sights by interest, state and season', icon: Compass },
    { to: '/destinations', label: 'Destinations', desc: 'Where to go, and when', icon: MapPinned },
    { to: '/hidden-gems', label: 'Hidden gems', desc: 'Quiet places travellers love', icon: Gem },
    { to: '/360', label: '360° tours', desc: 'VR tours, street view, orbit', icon: Rotate3d },
    { to: '/local-insights', label: 'Local insights', desc: 'ATMs, food, routes on one map', icon: MapIcon },
  ] },
  { title: 'Travel smart', items: [
    { to: '/safety', label: 'Safety & SOS', desc: 'Helplines, alerts, trusted contacts', icon: ShieldAlert },
    { to: '/safarnama', label: 'Safarnama', desc: 'Turn trip photos into a story reel', icon: BookImage },
    { to: '/voice-agent', label: 'Voice', desc: 'Talk in Hindi, Hinglish or English', icon: Mic },
    { to: '/features', label: 'Features', desc: 'Everything Safar can do', icon: LayoutGrid },
  ] },
];
export const MENU_FLAT = MENU.flatMap((g) => g.items).filter((i) => i.to !== '/chat');

/* Inline links for wide screens: the five most used. */
export const PRIMARY = ['/plan-trip', '/things-to-do', '/hidden-gems', '/360', '/local-insights'];

export function SiteMenu({ open, onClose, top = 76 }) {
  const { pathname } = useLocation();
  const isOn = (to) => pathname === to || pathname.startsWith(`${to}/`);

  useEffect(() => { onClose(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open, onClose]);

  // portalled to <body>: the headers use backdrop-filter, which would otherwise trap position:fixed
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.button type="button" aria-label="Close menu" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 cursor-default bg-pine-950/30 backdrop-blur-[3px]" style={{ top }} />
          <motion.div role="dialog" aria-label="Site menu"
            initial={{ opacity: 0, y: -10, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className="fixed inset-x-3 z-50 mx-auto max-h-[calc(100svh-96px)] max-w-[1180px] overflow-y-auto rounded-[28px] border border-pine-900/10 bg-meadow-50 p-3 text-pine-900 shadow-[0_30px_80px_-30px_rgba(11,22,16,0.55)] sm:inset-x-6 sm:p-4"
            style={{ top }}>
            <div className="grid gap-3 lg:grid-cols-[1fr_1fr_1fr_300px]">
              {MENU.map((g) => (
                <div key={g.title} className="rounded-[22px] bg-white/70 p-2.5">
                  <p className="px-3 pb-2 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.22em] text-pine-500">{g.title}</p>
                  <div className="space-y-0.5">
                    {g.items.map((it) => {
                      const on = isOn(it.to);
                      return (
                        <Link key={it.to} to={it.to} onClick={onClose} aria-current={on ? 'page' : undefined}
                          className={cn('group flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors', on ? 'bg-pine-900 text-white' : 'hover:bg-meadow-100')}>
                          <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors',
                            on ? 'bg-zest-400 text-pine-950' : 'bg-meadow-100 text-pine-700 group-hover:bg-zest-300 group-hover:text-pine-950')}>
                            <it.icon size={17} strokeWidth={1.8} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2 text-[14.5px] font-medium tracking-[-0.01em]">{it.label}
                              {on && <span className="rounded-full bg-zest-400 px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-[0.12em] text-pine-950">Here</span>}</span>
                            <span className={cn('block truncate text-[12.5px] font-light', on ? 'text-white/65' : 'text-pine-500')}>{it.desc}</span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="relative hidden overflow-hidden rounded-[22px] bg-pine-900 text-white lg:block">
                <img src={IMG.ladakhRoad(700)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
                <div className="absolute inset-0 bg-gradient-to-t from-pine-950 via-pine-950/40 to-transparent" />
                <div className="relative flex h-full flex-col justify-end p-5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-zest-300">Talk to Safar</p>
                  <p className="mt-2 text-[20px] font-medium leading-tight tracking-[-0.02em]">“Mujhe Hampi dikhao, phir 3 din ka plan banao.”</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link to="/voice" onClick={onClose} className="btn-zest py-1.5 pl-4 pr-1.5 text-[13px] font-medium">Start talking <span className="arrow-dot h-7 w-7"><ArrowUpRight size={14} /></span></Link>
                    <Link to="/hidden-gems/share" onClick={onClose} className="flex items-center gap-1.5 rounded-full border border-white/25 px-3.5 py-2 text-[12.5px] text-white/85 hover:bg-white/10"><Upload size={13} />Share a gem</Link>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
