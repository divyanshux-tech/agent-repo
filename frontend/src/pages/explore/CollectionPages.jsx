import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import {
  PageShell, Section, Breadcrumbs, Rail, DestinationCard, AttractionCard, EmptyState, interestIcon, useSaved, useTopOnChange,
} from '../../components/explore/ui';
import { INTERESTS, REGIONS, byInterest, linkTo, resolveSaved } from '../../data/india';

/* /things-to-do/interest/:key — every place and sight for one interest, filterable by region. */
export function InterestPage() {
  const { key } = useParams();
  useTopOnChange(key);
  const interest = INTERESTS.find((i) => i.key === key);
  const [region, setRegion] = useState('all');
  const data = useMemo(() => (interest ? byInterest(interest.key) : { destinations: [], attractions: [] }), [interest]);
  if (!interest) return <PageShell><EmptyState title="Unknown interest" body="Pick one from the Things to do page." /></PageShell>;

  const Icon = interestIcon(interest.key);
  const inRegion = (x) => region === 'all' || x.region === region;
  const regionOf = (a) => data.destinations.find((d) => d.slug === a.destSlug)?.region;
  const dests = data.destinations.filter(inRegion);
  const sights = data.attractions.filter((a) => region === 'all' || regionOf(a) === region || a.region === region);

  return (
    <PageShell>
      <div className="mx-auto max-w-[1240px] px-5 pt-6 sm:px-8">
        <Breadcrumbs items={[{ label: 'India', to: linkTo.home() }, { label: interest.label }]} />
        <div className="mt-6 flex items-center gap-4">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-zest-400 text-pine-950"><Icon size={26} /></span>
          <div>
            <h1 className="font-heading text-[36px] font-normal leading-none tracking-[-0.04em] text-pine-900 md:text-[46px]">{interest.label}</h1>
            <p className="mt-2 text-[15px] text-pine-500">{interest.blurb} · {data.attractions.length} sights in {data.destinations.length} places</p>
          </div>
        </div>
        <div className="scrollbar-hide -mx-5 mt-8 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          {[{ key: 'all', label: 'All India' }, ...REGIONS].map((r) => (
            <button key={r.key} onClick={() => setRegion(r.key)}
              className={`shrink-0 rounded-full px-4 py-2 text-[13.5px] ${region === r.key ? 'bg-pine-900 text-white' : 'border border-pine-900/15 bg-white text-pine-700 hover:border-pine-900/40'}`}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {dests.length > 0 && (
        <Section title="Places" sub={`${dests.length} destination${dests.length > 1 ? 's' : ''}`} className="!mt-10">
          <Rail itemWidth={280}>{dests.map((d) => <DestinationCard key={d.slug} dest={d} />)}</Rail>
        </Section>
      )}
      <Section title="Sights & things to do" sub={`${sights.length} to choose from`}>
        {sights.length ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {sights.map((a) => <AttractionCard key={`${a.destSlug}/${a.slug}`} att={a} />)}
          </div>
        ) : <p className="text-[14.5px] text-pine-500">Nothing in this region yet. Try All India.</p>}
      </Section>
    </PageShell>
  );
}

/* /things-to-do/saved — places saved on this device. */
export function SavedPage() {
  useTopOnChange('saved');
  const saved = useSaved();
  const items = saved.map(resolveSaved).filter(Boolean);
  const dests = items.filter((i) => !i.destSlug);
  const sights = items.filter((i) => i.destSlug);
  return (
    <PageShell>
      <div className="mx-auto max-w-[1240px] px-5 pt-6 sm:px-8">
        <Breadcrumbs items={[{ label: 'India', to: linkTo.home() }, { label: 'Saved' }]} />
        <h1 className="mt-6 font-heading text-[36px] font-normal tracking-[-0.04em] text-pine-900 md:text-[46px]">Saved places</h1>
        <p className="mt-2 text-[15px] text-pine-500">Saved on this device. Ask Safar to turn them into a trip.</p>
      </div>
      {items.length === 0 ? (
        <EmptyState title="Nothing saved yet" body="Tap the bookmark on any place or sight to keep it here." />
      ) : (
        <>
          {dests.length > 0 && (
            <Section title="Destinations" className="!mt-10">
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">{dests.map((d) => <DestinationCard key={d.slug} dest={d} />)}</div>
            </Section>
          )}
          {sights.length > 0 && (
            <Section title="Sights">
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">{sights.map((a) => <AttractionCard key={`${a.destSlug}/${a.slug}`} att={a} />)}</div>
            </Section>
          )}
          <div className="mx-auto mt-12 max-w-[1240px] px-5 sm:px-8">
            <Link to={linkTo.plan(`Make me a trip covering: ${items.map((i) => (i.destSlug ? `${i.name} (${i.destName})` : i.name)).join(', ')}`)}
              className="btn-zest px-6 py-3 text-[15px] font-medium"><Bookmark size={16} /> Turn my saved places into a trip</Link>
          </div>
        </>
      )}
    </PageShell>
  );
}
