import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, MapPin, Search, X } from 'lucide-react';
import { DestinationCard, PageShell, Photo, interestIcon } from '../../components/explore/ui';
import { Band, CTABand, Eyebrow, H1, H2, Lead, Stat, ZestLink } from '../../components/site/blocks';
import { Reveal } from '../../components/fx/Motion';
import {
  DESTINATIONS, INTERESTS, MONTHS_LONG, REGIONS, counts, currentMonth, inSeason, linkTo,
} from '../../data/india';

/* /destinations — the whole catalogue: filter by region, interest and travel month. Every card opens the
   destination's Things-to-do page (sights, experiences, tips, hidden gems nearby, live facts). */

const SORTS = [['season', 'In season first'], ['az', 'A to Z'], ['short', 'Short trips first']];

export default function DestinationsPage() {
  const [region, setRegion] = useState('');
  const [interest, setInterest] = useState('');
  const [month, setMonth] = useState(0);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('season');
  const c = counts();
  const now = currentMonth();

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    const m = month || now;
    const out = DESTINATIONS.filter((d) => (!region || d.region === region) && (!interest || d.interests.includes(interest))
      && (!month || inSeason(d, month))
      && (!n || `${d.name} ${d.state} ${d.tagline}`.toLowerCase().includes(n)));
    if (sort === 'az') out.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'short') out.sort((a, b) => (a.idealDays || 9) - (b.idealDays || 9));
    if (sort === 'season') out.sort((a, b) => Number(inSeason(b, m)) - Number(inSeason(a, m)) || (b.iconic ? 1 : 0) - (a.iconic ? 1 : 0));
    return out;
  }, [region, interest, month, q, sort, now]);

  const featured = DESTINATIONS.filter((d) => d.iconic && inSeason(d, now)).slice(0, 3);
  const heroes = featured.length >= 3 ? featured : DESTINATIONS.filter((d) => d.iconic).slice(0, 3);
  const regionCount = (k) => DESTINATIONS.filter((d) => d.region === k).length;
  const active = region || interest || month || q;

  return (
    <PageShell>
      <section className="mx-auto max-w-[1240px] px-5 pt-10 sm:px-8 md:pt-16">
        <div className="grid items-end gap-10 lg:grid-cols-[1fr_1.05fr]">
          <Reveal>
            <Eyebrow>Destinations</Eyebrow>
            <H1>Every corner of India, <span className="text-pine-500">one place to start.</span></H1>
            <Lead className="mt-6 max-w-[520px]">
              From Himalayan passes to backwater villages: what to see, when to go, how long to stay and how to get there,
              with hidden gems nearby. Pick one and Safar plans the rest.
            </Lead>
            <div className="mt-10 grid max-w-[520px] grid-cols-3 gap-6">
              <Stat value={c.states} label="states & UTs" />
              <Stat value={c.destinations} label="destinations" />
              <Stat value={c.attractions} label="sights to see" />
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="grid h-[420px] grid-cols-[1.25fr_1fr] gap-3">
              {heroes[0] && (
                <Link to={linkTo.dest(heroes[0])} className="group relative overflow-hidden rounded-[30px]">
                  <Photo item={heroes[0]} width={960} eager className="h-full" imgClassName="transition-transform duration-1000 group-hover:scale-105" />
                  <span className="frost absolute bottom-4 left-4 rounded-full px-3 py-1.5 text-[12.5px] text-white">{heroes[0].name}</span>
                </Link>
              )}
              <div className="grid grid-rows-2 gap-3">
                {heroes.slice(1, 3).map((d) => (
                  <Link key={d.slug} to={linkTo.dest(d)} className="group relative overflow-hidden rounded-[26px]">
                    <Photo item={d} width={500} eager className="h-full" imgClassName="transition-transform duration-1000 group-hover:scale-105" />
                    <span className="frost absolute bottom-3 left-3 rounded-full px-3 py-1 text-[12px] text-white">{d.name}</span>
                  </Link>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* regions as big tiles */}
      <Band className="!mt-20">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {REGIONS.filter((r) => regionCount(r.key)).map((r) => (
            <button key={r.key} onClick={() => setRegion(region === r.key ? '' : r.key)}
              className={`rounded-[22px] p-4 text-left transition-colors ${region === r.key ? 'bg-pine-900 text-white' : 'border border-pine-900/10 bg-white hover:border-pine-900/30'}`}>
              <div className="font-heading text-[18px] font-medium tracking-[-0.035em]">{r.label}</div>
              <div className={`mt-1 text-[12.5px] font-light ${region === r.key ? 'text-white/70' : 'text-pine-500'}`}>{regionCount(r.key)} places</div>
            </button>
          ))}
        </div>
      </Band>

      <Band className="!mt-10" id="all">
        <div className="sticky top-[68px] z-10 -mx-5 border-b border-pine-900/10 bg-meadow-50/95 px-5 py-4 backdrop-blur sm:mx-0 sm:rounded-[26px] sm:border sm:px-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="flex h-11 flex-1 items-center gap-2 rounded-full border border-pine-900/15 bg-white px-4">
              <Search size={15} className="text-pine-500" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name or state" aria-label="Filter destinations"
                className="min-w-0 flex-1 bg-transparent text-[14px] font-light outline-none placeholder:text-pine-400" />
            </label>
            <div className="flex flex-wrap gap-2">
              <label className="flex h-11 items-center gap-2 rounded-full border border-pine-900/15 bg-white pl-4 pr-2 text-[14px] font-light">
                <CalendarDays size={15} className="text-pine-500" />
                <select value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="Travel month" className="bg-transparent outline-none">
                  <option value={0}>Any month</option>
                  {MONTHS_LONG.map((m, i) => <option key={m} value={i + 1}>Good in {m}</option>)}
                </select>
              </label>
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" className="h-11 rounded-full border border-pine-900/15 bg-white px-4 text-[14px] font-light outline-none">
                {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              {active && (
                <button onClick={() => { setRegion(''); setInterest(''); setMonth(0); setQ(''); }} className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[13.5px] text-pine-700 hover:bg-white">
                  <X size={14} /> Clear
                </button>
              )}
            </div>
          </div>
          <div className="scrollbar-hide mt-3 flex gap-2 overflow-x-auto">
            {INTERESTS.map((it) => {
              const Icon = interestIcon(it.key);
              const on = interest === it.key;
              return (
                <button key={it.key} onClick={() => setInterest(on ? '' : it.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] transition-colors ${on ? 'bg-pine-900 text-white' : 'border border-pine-900/15 bg-white font-light text-pine-700 hover:border-pine-900/40'}`}>
                  <Icon size={14} strokeWidth={1.6} /> {it.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mb-6 mt-8 flex items-baseline justify-between">
          <H2 className="!text-[26px] md:!text-[32px]">{list.length} {list.length === 1 ? 'destination' : 'destinations'}</H2>
          {month > 0 && <span className="text-[13px] font-light text-pine-500">good to visit in {MONTHS_LONG[month - 1]}</span>}
        </div>
        {list.length ? (
          <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {list.map((d) => <DestinationCard key={d.slug} dest={d} />)}
          </div>
        ) : (
          <div className="rounded-[26px] border border-dashed border-pine-900/20 p-10 text-center">
            <p className="text-[15px] font-light text-pine-600">Nothing matches all of those. Try a different month or interest, or ask Safar.</p>
            <ZestLink to="/chat" className="mt-4">Ask Safar</ZestLink>
          </div>
        )}
      </Band>

      <Band>
        <div className="grid items-center gap-8 rounded-[36px] bg-white p-8 md:grid-cols-[1fr_auto] md:p-12">
          <div>
            <Eyebrow>Off the list</Eyebrow>
            <H2 className="!text-[28px] md:!text-[38px]">Looking for somewhere nobody’s heard of?</H2>
            <Lead className="mt-3 max-w-[560px]">Travellers share underrated places with photos, a safety check and local tips.</Lead>
          </div>
          <div className="flex flex-wrap gap-3">
            <ZestLink to="/hidden-gems">See hidden gems</ZestLink>
            <Link to="/hidden-gems/share" className="inline-flex items-center gap-2 rounded-full border border-pine-900/15 px-5 py-3 text-[14px] font-medium"><MapPin size={15} /> Share one</Link>
          </div>
        </div>
      </Band>

      <CTABand title="Not sure where to go?" sub="Tell Safar your dates, budget and what you love. It suggests places in season and plans the whole trip."
        primary={{ to: '/chat?q=' + encodeURIComponent('Suggest places in India for my next trip'), label: 'Get suggestions' }}
        secondary={{ to: '/things-to-do', label: 'Browse things to do' }} />
    </PageShell>
  );
}
