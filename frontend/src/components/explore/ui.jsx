import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Landmark, Flame, MountainSnow, Waves, PawPrint, Droplets, Trees, Tent, UtensilsCrossed, Palette, MapPin,
  Search, ChevronLeft, ChevronRight, Bookmark, BookmarkCheck, ArrowUpRight, Award, Clock, MessageSquare, X, Menu,
} from 'lucide-react';
import { Logo } from '../brand/Logo';
import {
  MONTHS, linkTo, photoFor, searchAll, loadSaved, toggleSaved, savedKeyOf, INTERESTS, inSeason,
} from '../../data/india';
import { useWikiPhoto } from '../../data/india/wikiPhotos';
import { FloatingSOS } from '../safety/SosModal';

/* Things-to-do pages share the public "sage & lime" look: meadow paper, pine ink, zest accents,
   photos in soft 24–28 px frames. Content is static; the only network call is the free Wikipedia
   photo lookup for places that photos.json doesn't cover yet. */

export const ICONS = { Landmark, Flame, MountainSnow, Waves, PawPrint, Droplets, Trees, Tent, UtensilsCrossed, Palette };
export const interestIcon = (key) => ICONS[INTERESTS.find((i) => i.key === key)?.icon] || MapPin;

const formatINR = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
export { formatINR };

/* ── saved places ──────────────────────────────────────────────────────────── */
export const useSaved = () => {
  const [saved, setSaved] = useState(loadSaved);
  useEffect(() => {
    const on = () => setSaved(loadSaved());
    window.addEventListener('nura:saved', on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener('nura:saved', on); window.removeEventListener('storage', on); };
  }, []);
  return saved;
};

export const SaveButton = ({ item, variant = 'icon', className = '' }) => {
  const saved = useSaved();
  const on = saved.includes(savedKeyOf(item));
  const click = (e) => { e.preventDefault(); e.stopPropagation(); toggleSaved(item); };
  if (variant === 'text') {
    return (
      <button onClick={click} aria-pressed={on}
        className={`inline-flex items-center gap-2 rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13.5px] font-medium text-pine-900 transition-colors hover:border-pine-900/40 ${className}`}>
        {on ? <BookmarkCheck size={16} className="text-pine-700" /> : <Bookmark size={16} />} {on ? 'Saved' : 'Save'}
      </button>
    );
  }
  return (
    <button onClick={click} aria-label={on ? `Remove ${item.name} from saved` : `Save ${item.name}`} aria-pressed={on}
      className={`grid h-9 w-9 place-items-center rounded-full bg-white/95 text-pine-900 shadow-sm transition-transform hover:scale-105 ${className}`}>
      {on ? <BookmarkCheck size={16} className="text-pine-700" /> : <Bookmark size={16} />}
    </button>
  );
};

/* ── photo with a designed placeholder ─────────────────────────────────────── */
const PALETTES = [
  ['#22412B', '#86998A'], ['#0D554F', '#A9D3CD'], ['#BF5530', '#FAE2D6'], ['#18301F', '#C3CCA8'],
  ['#126B63', '#E6F58A'], ['#355A3E', '#F2D28A'], ['#0B4440', '#E58A62'],
];
const hash = (s) => [...(s || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export const Photo = ({ item, width = 960, className = '', imgClassName = '', icon, showCredit = false, eager = false }) => {
  const baked = useMemo(() => photoFor(item, width), [item, width]);
  const live = useWikiPhoto(baked ? null : item, width); // only fetched when nothing is baked in
  const photo = baked || live;
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [photo?.src]);
  const [a, b] = PALETTES[hash(item?.name) % PALETTES.length];
  const Icon = icon || interestIcon(item?.interests?.[0]);
  return (
    <div className={`relative overflow-hidden bg-pine-800 ${className}`}>
      {photo && !failed ? (
        <img src={photo.src} alt={item.name} loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(true)}
          className={`h-full w-full object-cover ${imgClassName}`} />
      ) : (
        <div className="absolute inset-0" style={{ background: `radial-gradient(120% 90% at 20% 10%, ${b}55, transparent 60%), linear-gradient(150deg, ${a}, #0B1610)` }}>
          <div className="absolute inset-0 bg-jaali-light opacity-70" />
          <Icon className="absolute bottom-4 right-4 text-white/25" size={64} strokeWidth={1} />
        </div>
      )}
      {showCredit && photo && !failed && (
        <a href={photo.page || 'https://commons.wikimedia.org'} target="_blank" rel="noreferrer"
          className="absolute bottom-2 right-2 max-w-[70%] truncate rounded-full bg-black/45 px-2 py-0.5 text-[10px] text-white/85 backdrop-blur hover:text-white">
          Photo: {photo.credit}
        </a>
      )}
    </div>
  );
};

/* ── chrome ────────────────────────────────────────────────────────────────── */
export const SearchBox = ({ big = false, autoFocus = false, placeholder = 'Search a place, monument, trek, beach…' }) => {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const boxRef = useRef(null);
  const results = useMemo(() => searchAll(q, 8), [q]);

  useEffect(() => {
    const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const go = (r) => { setOpen(false); setQ(''); navigate(r.to); };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    if (e.key === 'Enter' && results[active]) go(results[active]);
    if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative w-full">
      <div className={`flex items-center gap-3 rounded-full border border-pine-900/15 bg-white transition-shadow focus-within:border-pine-700/50 focus-within:shadow-[0_0_0_4px_rgba(215,238,78,0.35)] ${big ? 'h-[62px] pl-6 pr-2' : 'h-11 pl-4 pr-2'}`}>
        <Search size={big ? 20 : 17} className="shrink-0 text-pine-500" />
        <input value={q} autoFocus={autoFocus} placeholder={placeholder} aria-label="Search places in India"
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
          className={`min-w-0 flex-1 bg-transparent text-pine-900 outline-none placeholder:text-pine-400 ${big ? 'text-[16px]' : 'text-[14px]'}`} />
        {q && <button onClick={() => setQ('')} aria-label="Clear" className="grid h-8 w-8 place-items-center rounded-full text-pine-500 hover:bg-meadow-100"><X size={15} /></button>}
        {big && (
          <button onClick={() => results[0] && go(results[0])}
            className="btn-zest h-[46px] shrink-0 px-6 text-[14.5px] font-medium">Search</button>
        )}
      </div>
      {open && q.trim().length >= 2 && (
        <div className="absolute inset-x-0 top-[calc(100%+8px)] z-40 overflow-hidden rounded-[22px] border border-pine-900/10 bg-white p-1.5 shadow-[0_24px_60px_-20px_rgba(11,22,16,0.35)]">
          {results.length === 0 && <div className="px-4 py-3 text-[13.5px] text-pine-500">Nothing yet for “{q}”. Try a city, state or monument.</div>}
          {results.map((r, i) => (
            <button key={r.to} onMouseEnter={() => setActive(i)} onClick={() => go(r)}
              className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left ${i === active ? 'bg-meadow-100' : ''}`}>
              <Photo item={r.item} width={160} className="h-11 w-11 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-medium text-pine-900">{r.title}</div>
                <div className="truncate text-[12px] text-pine-500">{r.sub}</div>
              </div>
              <span className="shrink-0 rounded-full bg-meadow-100 px-2 py-0.5 text-[11px] text-pine-600">{r.kind}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* every public page shares these links (the homepage nav points here too) */
export const SITE_NAV = [
  { to: '/plan-trip', label: 'Plan a trip' },
  { to: '/things-to-do', label: 'Things to do' },
  { to: '/destinations', label: 'Destinations' },
  { to: '/hidden-gems', label: 'Hidden gems' },
  { to: '/safety', label: 'Safety & SOS' },
  { to: '/safarnama', label: 'Safarnama' },
  { to: '/360', label: '360° tours' },
  { to: '/local-insights', label: 'Local insights' },
  { to: '/checklist', label: 'Trip checklist' },
  { to: '/voice-agent', label: 'Voice' },
  { to: '/features', label: 'Features' },
];

export const ExploreHeader = ({ search = true }) => {
  const saved = useSaved();
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  const isOn = (to) => pathname === to || pathname.startsWith(`${to}/`);
  return (
    <header className="sticky top-0 z-30 border-b border-pine-900/10 bg-meadow-50/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[68px] max-w-[1240px] items-center gap-4 px-5 sm:px-8">
        <Link to="/" aria-label="Safar home" className="shrink-0"><Logo size={30} /></Link>
        <div className={`hidden flex-1 md:block ${search ? 'md:max-w-[340px] xl:max-w-[300px]' : ''}`}>{search && <SearchBox />}</div>
        <nav className="ml-auto flex items-center gap-0.5 text-[13.5px]">
          {SITE_NAV.map((n) => (
            <Link key={n.to} to={n.to}
              className={`hidden whitespace-nowrap rounded-full px-2.5 py-2 transition-colors 2xl:block ${isOn(n.to) ? 'bg-white text-pine-950' : 'text-pine-600 hover:bg-white hover:text-pine-900'}`}>
              {n.label}
            </Link>
          ))}
          <Link to={linkTo.saved()} aria-label="Saved places" className="flex items-center gap-1.5 rounded-full px-3 py-2 text-pine-700 hover:bg-white">
            <Bookmark size={15} />
            {saved.length > 0 && <span className="rounded-full bg-zest-400 px-1.5 text-[11px] font-semibold text-pine-950">{saved.length}</span>}
          </Link>
          <Link to="/chat" className="group btn-zest hidden py-1.5 pl-4 pr-1.5 text-[13.5px] font-medium sm:inline-flex">
            Plan with Safar <span className="arrow-dot h-8 w-8"><ArrowUpRight size={15} strokeWidth={1.75} /></span>
          </Link>
          <button onClick={() => setMenu((v) => !v)} aria-label="Menu" aria-expanded={menu}
            className="grid h-10 w-10 place-items-center rounded-full text-pine-900 hover:bg-white 2xl:hidden">
            {menu ? <X size={19} /> : <Menu size={19} />}
          </button>
        </nav>
      </div>
      {menu && (
        <nav className="mx-auto grid max-w-[1240px] grid-cols-2 gap-1 px-5 pb-4 sm:grid-cols-3 sm:px-8 2xl:hidden">
          {SITE_NAV.map((n) => (
            <Link key={n.to} to={n.to} onClick={() => setMenu(false)}
              className={`rounded-2xl px-4 py-3 text-[14px] ${isOn(n.to) ? 'bg-white text-pine-950' : 'text-pine-700 hover:bg-white'}`}>{n.label}</Link>
          ))}
          <Link to="/chat" onClick={() => setMenu(false)} className="btn-zest justify-center rounded-2xl px-4 py-3 text-[14px] font-medium sm:hidden">Plan with Safar</Link>
        </nav>
      )}
      {search && <div className="px-5 pb-3 md:hidden"><SearchBox /></div>}
    </header>
  );
};

export const ExploreFooter = () => (
  <footer className="mt-24 border-t border-pine-900/10 px-5 py-10 sm:px-8">
    <nav className="mx-auto mb-8 flex max-w-[1240px] flex-wrap gap-x-6 gap-y-2 text-[13.5px] font-light text-pine-600">
      {SITE_NAV.map((n) => <Link key={n.to} to={n.to} className="hover:text-pine-950">{n.label}</Link>)}
      <Link to="/hidden-gems/share" className="hover:text-pine-950">Share a hidden gem</Link>
      <Link to="/chat" className="hover:text-pine-950">Chat planner</Link>
      <Link to="/voice" className="hover:text-pine-950">Talk live</Link>
    </nav>
    <div className="mx-auto flex max-w-[1240px] flex-col gap-4 text-[12.5px] text-pine-500 md:flex-row md:items-center md:justify-between">
      <Logo size={26} />
      <p className="max-w-2xl leading-relaxed">
        Place guides are written for Safar. Photos are freely licensed images from Wikimedia Commons (credited on each photo)
        or Unsplash. Experience prices are typical starting prices; confirm with the operator before you go.
      </p>
    </div>
  </footer>
);

export const PageShell = ({ children, search = true, sos = true }) => (
  <div className="min-h-screen bg-meadow-50 font-sans text-pine-900 selection:bg-zest-300/70">
    <ExploreHeader search={search} />
    <main>{children}</main>
    <ExploreFooter />
    {sos && <FloatingSOS />}
  </div>
);

export const Section = ({ title, sub, action, children, className = '', id }) => (
  <section id={id} className={`mx-auto mt-16 max-w-[1240px] px-5 sm:px-8 ${className}`}>
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h2 className="font-heading text-[28px] font-medium leading-tight tracking-[-0.045em] text-pine-950 md:text-[34px]">{title}</h2>
        {sub && <p className="mt-1.5 text-[15px] font-light text-pine-500">{sub}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

export const Breadcrumbs = ({ items }) => (
  <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-pine-500">
    {items.map((it, i) => (
      <React.Fragment key={it.label}>
        {i > 0 && <ChevronRight size={12} className="text-pine-400" />}
        {it.to ? <Link to={it.to} className="hover:text-pine-900 hover:underline">{it.label}</Link> : <span className="text-pine-700">{it.label}</span>}
      </React.Fragment>
    ))}
  </nav>
);

/* ── horizontal carousel with arrow buttons ───────────────────────────────── */
export const Rail = ({ children, itemWidth = 300 }) => {
  const ref = useRef(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const update = () => {
    const el = ref.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  };
  useEffect(() => { update(); }, [children]);
  const step = (dir) => ref.current?.scrollBy({ left: dir * (ref.current.clientWidth - 80), behavior: 'smooth' });
  return (
    <div className="relative">
      <div ref={ref} onScroll={update} className="scrollbar-hide -mx-5 flex snap-x gap-5 overflow-x-auto scroll-px-5 px-5 pb-2 sm:-mx-8 sm:scroll-px-8 sm:px-8">
        {React.Children.map(children, (c) => <div className="shrink-0 snap-start" style={{ width: itemWidth }}>{c}</div>)}
      </div>
      {!edge.start && (
        <button onClick={() => step(-1)} aria-label="Scroll left"
          className="absolute -left-3 top-[38%] hidden h-11 w-11 place-items-center rounded-full border border-pine-900/10 bg-white shadow-card md:grid"><ChevronLeft size={18} /></button>
      )}
      {!edge.end && (
        <button onClick={() => step(1)} aria-label="Scroll right"
          className="absolute -right-3 top-[38%] hidden h-11 w-11 place-items-center rounded-full border border-pine-900/10 bg-white shadow-card md:grid"><ChevronRight size={18} /></button>
      )}
    </div>
  );
};

/* ── cards ─────────────────────────────────────────────────────────────────── */
export const MonthStrip = ({ months = [], compact = false }) => (
  <div className="flex gap-[3px]" aria-label={`Best months: ${months.map((m) => MONTHS[m - 1]).join(', ')}`}>
    {MONTHS.map((m, i) => {
      const on = months.includes(i + 1);
      return (
        <div key={m} className="flex flex-1 flex-col items-center gap-1">
          <span className={`h-1.5 w-full rounded-full ${on ? 'bg-pine-700' : 'bg-pine-900/10'}`} />
          {!compact && <span className={`text-[10px] ${on ? 'font-medium text-pine-800' : 'text-pine-400'}`}>{m[0]}</span>}
        </div>
      );
    })}
  </div>
);

export const Tag = ({ children, tone = 'light' }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium ${
    tone === 'dark' ? 'bg-pine-900 text-white' : tone === 'zest' ? 'bg-zest-400 text-pine-950' : 'bg-meadow-100 text-pine-700'}`}>
    {children}
  </span>
);

export const DestinationCard = ({ dest, tall = false }) => (
  <Link to={linkTo.dest(dest)} className="group block">
    <div className="relative">
      <Photo item={dest} width={720} className={`${tall ? 'aspect-[3/4]' : 'aspect-[4/3]'} rounded-[24px]`}
        imgClassName="transition-transform duration-700 group-hover:scale-[1.05]" />
      <SaveButton item={dest} className="absolute right-3 top-3" />
      {inSeason(dest) && <span className="absolute left-3 top-3"><Tag tone="zest">In season now</Tag></span>}
    </div>
    <div className="mt-3">
      <span className="inline-block text-[12.5px] font-light text-pine-500">{dest.state}</span>
      <h3 className="mt-0.5 font-heading text-[21px] font-medium leading-[1.1] tracking-[-0.04em] text-pine-950 group-hover:underline">{dest.name}</h3>
      <p className="mt-1 line-clamp-1 text-[14px] font-light text-pine-600">{dest.tagline}</p>
      <div className="mt-2.5"><MonthStrip months={dest.bestMonths} compact /></div>
    </div>
  </Link>
);

export const AttractionCard = ({ att, showPlace = true }) => (
  <Link to={linkTo.attraction(att)} className="group block">
    <div className="relative">
      <Photo item={att} width={720} className="aspect-[4/3] rounded-[24px]" imgClassName="transition-transform duration-700 group-hover:scale-[1.05]" />
      <SaveButton item={att} className="absolute right-3 top-3" />
      {att.unesco && <span className="absolute left-3 top-3"><Tag tone="dark"><Award size={12} /> UNESCO</Tag></span>}
    </div>
    <div className="mt-3">
      {showPlace && <span className="inline-block text-[12.5px] font-light text-pine-500">{att.destName}</span>}
      <h3 className="mt-0.5 line-clamp-2 font-heading text-[19px] font-medium leading-[1.15] tracking-[-0.035em] text-pine-950 group-hover:underline">{att.name}</h3>
      <div className="mt-1.5 flex items-center gap-3 text-[13px] font-light text-pine-500">
        <span>{att.type}</span>
        {att.duration && <span className="flex items-center gap-1"><Clock size={12} /> {att.duration}</span>}
      </div>
    </div>
  </Link>
);

export const ExperienceCard = ({ exp, dest }) => {
  const item = { name: exp.name, interests: [], wiki: null };
  const place = dest || null;
  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-[24px] border border-pine-900/10 bg-white">
      <div className="relative">
        <Photo item={place ? { ...place, name: place.name } : item} width={600} className="aspect-[16/10]"
          icon={interestIcon(({ trekking: 'adventure', cultural: 'culture', spiritual: 'spiritual' })[exp.categories?.[0]] || exp.categories?.[0])} />
        <span className="absolute left-3 top-3"><Tag>{(exp.categories || [])[0] || 'experience'}</Tag></span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <span className="text-[12.5px] font-light text-pine-500">{place ? `${place.name}, ` : ''}{exp.state}</span>
        <h3 className="mt-0.5 font-heading text-[18px] font-medium leading-[1.15] tracking-[-0.035em] text-pine-950">{exp.name}</h3>
        {exp.note && <p className="mt-1.5 line-clamp-2 text-[13.5px] font-light leading-[1.5] text-pine-600">{exp.note}</p>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <div>
            <div className="text-[11.5px] text-pine-500">typically from</div>
            <div className="font-heading text-[19px] font-medium tracking-[-0.03em] text-pine-950">{formatINR(exp.priceInr)} <span className="text-[12px] font-light text-pine-500">/ person</span></div>
            <div className="text-[11.5px] text-pine-500">{exp.hours} h{exp.difficulty ? ` · ${exp.difficulty}` : ''}</div>
          </div>
          <Link to={linkTo.plan(`Plan "${exp.name}" in ${place ? place.name : exp.state} for me`)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-pine-900 px-3.5 py-2 text-[12.5px] font-medium text-white hover:bg-pine-800">
            <MessageSquare size={13} /> Plan it
          </Link>
        </div>
      </div>
    </div>
  );
};

export const StateCard = ({ state, count }) => (
  <Link to={linkTo.state(state)} className="group relative block overflow-hidden rounded-[22px]">
    <Photo item={state} width={600} className="aspect-[5/4]" imgClassName="transition-transform duration-700 group-hover:scale-[1.06]" />
    <div className="absolute inset-0 bg-gradient-to-t from-pine-950/85 via-pine-950/15 to-transparent" />
    <div className="absolute inset-x-4 bottom-3.5 text-white">
      <div className="font-heading text-[19px] font-medium leading-tight tracking-[-0.035em]">{state.name}</div>
      <div className="mt-0.5 text-[12.5px] font-light text-white/80">{count ? `${count} destination${count > 1 ? 's' : ''}` : state.tagline}</div>
    </div>
  </Link>
);

export const EmptyState = ({ title, body, to = linkTo.home(), cta = 'Back to Things to do' }) => (
  <div className="mx-auto max-w-[560px] px-5 py-28 text-center">
    <h1 className="font-heading text-[30px] font-light tracking-[-0.03em] text-pine-900">{title}</h1>
    <p className="mt-3 text-[15px] text-pine-500">{body}</p>
    <Link to={to} className="btn-zest mt-6 px-5 py-2.5 text-[14px] font-medium">{cta}</Link>
  </div>
);

/** Scroll to top whenever the page (route param) changes. */
export const useTopOnChange = (dep) => {
  useEffect(() => { window.scrollTo({ top: 0 }); }, [dep]);
};
