import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, CalendarDays, MessageSquare, Mic, Rotate3d, ShieldCheck } from 'lucide-react';
import {
  PageShell, Section, SearchBox, Rail, Photo, DestinationCard, AttractionCard, ExperienceCard, StateCard,
  interestIcon, Tag, useTopOnChange,
} from '../../components/explore/ui';
import {
  DESTINATIONS, ATTRACTIONS, STATES, EXPERIENCES, INTERESTS, REGIONS, MONTHS_LONG, linkTo, currentMonth, inSeason,
  expDestination, destinationsInState, byInterest, counts, getAttraction, photoFor,
} from '../../data/india';

/* /things-to-do — discover India: search, interests, what's in season, iconic places, every state. */

const pickDaily = (list, n) => {
  // a stable "today's picks" rotation without randomness on every render
  const day = Math.floor(Date.now() / 86400000);
  if (list.length <= n) return list;
  const start = day % list.length;
  return [...list.slice(start), ...list.slice(0, start)].slice(0, n);
};

export default function ThingsToDoHome() {
  useTopOnChange('home');
  const month = currentMonth();
  const c = counts();

  const iconic = useMemo(() => DESTINATIONS.filter((d) => d.iconic), []);
  const seasonal = useMemo(() => DESTINATIONS.filter((d) => inSeason(d, month)), [month]);
  const trending = useMemo(() => pickDaily(seasonal.filter((d) => (d.themes || []).length || d.attractions.length >= 3), 6), [seasonal]);
  const offbeat = useMemo(() => pickDaily(DESTINATIONS.filter((d) => d.offbeat), 12), []);
  const unesco = useMemo(() => ATTRACTIONS.filter((a) => a.unesco), []);
  const covers = useMemo(interestCovers, []);
  const mustDos = useMemo(() => pickDaily(EXPERIENCES.filter((e) => (e.months || []).includes(month)), 12), [month]);

  return (
    <PageShell search={false}>
      <Hero total={c} />

      <Section title="Find things to do by interest" sub="Whatever you're into, India has a place for it">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {INTERESTS.map((it) => <InterestTile key={it.key} interest={it} cover={covers[it.key]} />)}
        </div>
      </Section>

      {mustDos.length > 0 && (
        <Section title={`Must-dos in ${MONTHS_LONG[month - 1]}`} sub="Experiences that are in season right now, with typical prices">
          <Rail itemWidth={300}>
            {mustDos.map((e) => <ExperienceCard key={e.id} exp={e} dest={expDestination(e)} />)}
          </Rail>
        </Section>
      )}

      <Section title="Iconic places you need to see" sub="The ones every Indian traveller has on their list">
        <Rail itemWidth={300}>
          {iconic.map((d) => <IconicCard key={d.slug} dest={d} />)}
        </Rail>
      </Section>

      {trending.length > 0 && (
        <Section title="Must-dos in places that are in season" sub={`Best visited in ${MONTHS_LONG[month - 1]}: pick a place, then pick what to do there`}>
          <div className="grid gap-5 md:grid-cols-2">
            {trending.map((d) => <ThemeCard key={d.slug} dest={d} />)}
          </div>
        </Section>
      )}

      <ValueStrip />

      {unesco.length > 0 && (
        <Section title="UNESCO World Heritage in India" sub="Monuments and landscapes the world has agreed to protect">
          <Rail itemWidth={280}>
            {unesco.map((a) => <AttractionCard key={`${a.destSlug}/${a.slug}`} att={a} />)}
          </Rail>
        </Section>
      )}

      {offbeat.length > 0 && (
        <Section title="Offbeat India" sub="Quieter places, big on character">
          <Rail itemWidth={280}>
            {offbeat.map((d) => <DestinationCard key={d.slug} dest={d} />)}
          </Rail>
        </Section>
      )}

      <StatesByRegion />
    </PageShell>
  );
}

/* ── hero ──────────────────────────────────────────────────────────────────── */
const Hero = ({ total }) => {
  const backdrop = DESTINATIONS.filter((d) => d.iconic).slice(0, 5);
  return (
    <section className="relative overflow-hidden border-b border-pine-900/10 bg-meadow-100">
      <div className="pointer-events-none absolute inset-0 bg-jaali opacity-60" />
      <div className="relative mx-auto grid max-w-[1240px] items-center gap-10 px-5 py-14 sm:px-8 md:py-20 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <div className="mb-5 flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.2em] text-pine-500">
            <span className="h-1.5 w-1.5 rounded-full bg-pine-700" /> Things to do in India
          </div>
          <h1 className="font-heading text-[44px] font-light leading-[0.98] tracking-[-0.045em] text-pine-900 md:text-[68px]">
            Where to in <span className="italic font-serif font-normal">India?</span>
          </h1>
          <p className="mt-5 max-w-[520px] text-[16px] leading-relaxed text-pine-600">
            {total.states} states and union territories, {total.destinations} destinations and {total.attractions} sights,
            each with what to see, when to go and how to get there.
          </p>
          <div className="mt-8 max-w-[600px]"><SearchBox big /></div>
          <div className="mt-4 flex flex-wrap gap-2 text-[13px]">
            {['Taj Mahal', 'Hampi', 'Spiti Valley', 'Kaziranga', 'Varanasi'].map((s) => (
              <QuickLink key={s} name={s} />
            ))}
          </div>
        </div>
        <div className="relative hidden h-[440px] lg:block">
          {backdrop.slice(0, 3).map((d, i) => (
            <Link key={d.slug} to={linkTo.dest(d)}
              className={`group absolute overflow-hidden rounded-[28px] border-4 border-white shadow-lift ${
                ['left-0 top-6 h-[300px] w-[230px] -rotate-3', 'left-[180px] top-0 z-10 h-[360px] w-[260px] rotate-2', 'right-0 top-[150px] h-[280px] w-[220px] rotate-[4deg]'][i]}`}>
              <Photo item={d} width={600} eager className="h-full w-full" imgClassName="transition-transform duration-700 group-hover:scale-105" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-pine-950/80 to-transparent p-4 text-white">
                <div className="font-heading text-[17px] font-medium">{d.name}</div>
                <div className="text-[11.5px] text-white/75">{d.state}</div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};

const QuickLink = ({ name }) => {
  const n = name.toLowerCase();
  const dest = DESTINATIONS.find((d) => d.name.toLowerCase() === n)
    || DESTINATIONS.find((d) => d.name.toLowerCase().startsWith(n) || d.slug.startsWith(n.replace(/\s+/g, '-')));
  const att = !dest && ATTRACTIONS.find((a) => a.name.toLowerCase() === n);
  const to = dest ? linkTo.dest(dest) : att ? linkTo.attraction(att) : null;
  if (!to) return null;
  return <Link to={to} className="rounded-full border border-pine-900/15 bg-white/70 px-3.5 py-1.5 text-pine-700 hover:border-pine-900/40 hover:text-pine-900">{name}</Link>;
};

/* ── interest tiles ────────────────────────────────────────────────────────── */
/* One cover per interest, never the same place twice: prefer a place whose *main* interest is this one and
   that has a baked photo, so "Lakes", "Nature" and "Adventure" don't all show Rishikesh. */
function interestCovers() {
  const used = new Set();
  const out = {};
  for (const it of INTERESTS) {
    const { destinations, attractions } = byInterest(it.key);
    const score = (x) => (x.interests?.[0] === it.key ? 4 : 0) + (photoFor(x, 600) ? 2 : 0) + (x.iconic ? 1 : 0);
    const pool = [...destinations, ...attractions].filter((x) => !used.has(x.name)).sort((a, b) => score(b) - score(a));
    const pick = pool[0];
    if (pick) used.add(pick.name);
    out[it.key] = pick || null;
  }
  return out;
}

const InterestTile = ({ interest, cover }) => {
  const Icon = interestIcon(interest.key);
  const { destinations, attractions } = byInterest(interest.key);
  return (
    <Link to={linkTo.interest(interest.key)} className="group relative block overflow-hidden rounded-[22px]">
      <Photo item={cover || { name: interest.label, interests: [interest.key] }} width={600} className="aspect-square"
        imgClassName="transition-transform duration-700 group-hover:scale-[1.07]" />
      <div className="absolute inset-0 bg-gradient-to-t from-pine-950/85 via-pine-950/20 to-transparent" />
      <div className="absolute left-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-pine-900"><Icon size={16} /></div>
      <div className="absolute inset-x-4 bottom-3.5 text-white">
        <div className="font-heading text-[19px] font-medium leading-tight tracking-[-0.02em]">{interest.label}</div>
        <div className="mt-0.5 text-[12px] text-white/75">{attractions.length} sights · {destinations.length} places</div>
      </div>
    </Link>
  );
};

/* ── iconic card: full-bleed photo with the name on it ─────────────────────── */
const IconicCard = ({ dest }) => (
  <Link to={linkTo.dest(dest)} className="group relative block overflow-hidden rounded-[24px]">
    <Photo item={dest} width={720} className="aspect-square" imgClassName="transition-transform duration-700 group-hover:scale-[1.06]" />
    <div className="absolute inset-0 bg-gradient-to-t from-pine-950/80 via-transparent to-transparent" />
    <div className="absolute inset-x-5 bottom-4 text-white">
      <div className="font-heading text-[24px] font-medium leading-tight tracking-[-0.03em]">{dest.name}</div>
      <div className="text-[13px] text-white/80">{dest.state}</div>
    </div>
  </Link>
);

/* ── a destination with three "do this there" chips ───────────────────────── */
const ThemeCard = ({ dest }) => {
  const themes = (dest.themes || []).map((s) => getAttraction(dest.slug, s)).filter(Boolean);
  const chips = (themes.length ? themes : dest.attractions).slice(0, 3);
  return (
    <div className="flex gap-5 rounded-[26px] border border-pine-900/10 bg-white p-4">
      <Link to={linkTo.dest(dest)} className="group relative block w-[42%] shrink-0 overflow-hidden rounded-[20px]">
        <Photo item={dest} width={600} className="aspect-square h-full" imgClassName="transition-transform duration-700 group-hover:scale-[1.05]" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col py-1">
        <Link to={linkTo.dest(dest)} className="font-heading text-[24px] font-medium leading-tight tracking-[-0.03em] text-pine-900 hover:underline">{dest.name}</Link>
        <div className="mt-0.5 text-[12.5px] text-pine-500">{dest.state}</div>
        <div className="mt-4 flex flex-col items-start gap-2">
          {chips.map((a) => (
            <Link key={a.slug} to={linkTo.attraction(a)}
              className="max-w-full truncate rounded-full border border-pine-900/15 px-4 py-2 text-[13.5px] text-pine-800 transition-colors hover:border-pine-900 hover:bg-meadow-50">
              {a.name}
            </Link>
          ))}
        </div>
        <Link to={linkTo.dest(dest)} className="mt-auto inline-flex items-center gap-1.5 pt-3 text-[13px] font-medium text-pine-700 hover:text-pine-900">
          All things to do <ArrowRight size={14} />
        </Link>
      </div>
    </div>
  );
};

/* ── why plan here ─────────────────────────────────────────────────────────── */
const ValueStrip = () => (
  <section className="mx-auto mt-16 max-w-[1240px] px-5 sm:px-8">
    <div className="grid gap-6 rounded-[28px] bg-meadow-100 px-6 py-8 md:grid-cols-3 md:px-10">
      {[
        { icon: CalendarDays, title: 'Know when to go', body: 'Every place shows its best months, so you skip the monsoon washouts and the peak-heat weeks.' },
        { icon: MessageSquare, title: 'Plan it in one chat', body: 'Tap “Plan with Safar” on any place: trains, stays and a day-by-day plan in Hindi, Hinglish or English.' },
        { icon: Rotate3d, title: 'See it before you go', body: 'Open famous sights in a live 360° view with a voice guide that tells you what you are looking at.' },
      ].map(({ icon: Icon, title, body }) => (
        <div key={title} className="text-center md:text-left">
          <Icon size={26} strokeWidth={1.5} className="mx-auto text-pine-700 md:mx-0" />
          <h3 className="mt-3 font-heading text-[18px] font-medium tracking-[-0.02em] text-pine-900">{title}</h3>
          <p className="mt-1.5 text-[14px] leading-relaxed text-pine-600">{body}</p>
        </div>
      ))}
    </div>
  </section>
);

/* ── every state, by region ────────────────────────────────────────────────── */
const StatesByRegion = () => {
  const [region, setRegion] = useState('north');
  const states = STATES.filter((s) => s.region === region);
  return (
    <Section title="Explore every state and union territory" sub="From Ladakh to Lakshadweep" id="states">
      <div className="scrollbar-hide -mx-5 mb-6 flex gap-2 overflow-x-auto px-5 sm:-mx-8 sm:px-8">
        {REGIONS.map((r) => (
          <button key={r.key} onClick={() => setRegion(r.key)}
            className={`shrink-0 rounded-full px-4 py-2 text-[13.5px] transition-colors ${
              region === r.key ? 'bg-pine-900 text-white' : 'border border-pine-900/15 bg-white text-pine-700 hover:border-pine-900/40'}`}>
            {r.label} <span className="opacity-60">{STATES.filter((s) => s.region === r.key).length}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {states.map((s) => <StateCard key={s.slug} state={s} count={destinationsInState(s).length} />)}
      </div>
      <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-[28px] bg-pine-900 px-6 py-8 text-white md:flex-row md:px-10">
        <div>
          <Tag tone="zest"><ShieldCheck size={12} /> Free to use</Tag>
          <h3 className="mt-3 font-heading text-[24px] font-light tracking-[-0.03em]">Can’t decide? Tell Safar what you like.</h3>
          <p className="mt-1 text-[14px] text-white/70">“5 din, ₹25,000, pahad aur kam bheed” is enough to start.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/chat" className="group btn-zest py-1.5 pl-5 pr-1.5 text-[14px] font-medium">
            Plan with Safar <span className="arrow-dot h-9 w-9"><ArrowUpRight size={16} strokeWidth={1.75} /></span>
          </Link>
          <Link to="/voice" className="btn-ghost-light px-5 py-2.5 text-[14px]"><Mic size={15} /> Talk</Link>
        </div>
      </div>
    </Section>
  );
};
