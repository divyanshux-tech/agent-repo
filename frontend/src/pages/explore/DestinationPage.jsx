import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Award, CalendarDays, Clock, Images, Lightbulb, MapPin, MessageSquare, Mic, Navigation, Rotate3d, X,
} from 'lucide-react';
import {
  PageShell, Section, Breadcrumbs, Photo, Rail, DestinationCard, ExperienceCard, SaveButton, MonthStrip, Tag,
  EmptyState, interestIcon, useTopOnChange,
} from '../../components/explore/ui';
import { LiveExperiences, LivePlace } from '../../components/explore/live';
import NearbyGems from '../../components/gems/NearbyGems';
import {
  getDestination, getState, galleryFor, experiencesFor, similarDestinations, linkTo, MONTHS, INTERESTS, REGIONS, inSeason,
} from '../../data/india';

/* /things-to-do/:dest — one destination: photos, what to see, experiences, tips, when to go. */

const monthRange = (months) => {
  if (!months?.length) return null;
  const sorted = [...months].sort((a, b) => a - b);
  return sorted.map((m) => MONTHS[m - 1]).join(', ');
};

export default function DestinationPage() {
  const { dest: slug } = useParams();
  useTopOnChange(slug);
  const dest = getDestination(slug);
  if (!dest) {
    return <PageShell><EmptyState title="We don't have this place yet" body="Search for another destination, or ask Safar to plan it for you." /></PageShell>;
  }
  const state = getState(dest.stateSlug);
  const region = REGIONS.find((r) => r.key === dest.region);
  const gallery = galleryFor(dest);
  const { local, inState } = experiencesFor(dest);
  const similar = similarDestinations(dest);

  return (
    <PageShell>
      <div className="mx-auto max-w-[1240px] px-5 pt-6 sm:px-8">
        <Breadcrumbs items={[
          { label: 'India', to: linkTo.home() },
          ...(region ? [{ label: region.label, to: `${linkTo.home()}#states` }] : []),
          ...(state ? [{ label: state.name, to: linkTo.state(state) }] : []),
          { label: dest.name },
        ]} />

        <div className="mt-5 flex flex-wrap gap-2">
          {inSeason(dest) && <Tag tone="zest">In season now</Tag>}
          {dest.iconic && <Tag tone="dark">Iconic</Tag>}
          {dest.offbeat && <Tag>Offbeat</Tag>}
          {dest.kind && <Tag>{dest.kind}</Tag>}
        </div>
        <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h1 className="font-heading text-[38px] font-normal leading-[1.02] tracking-[-0.04em] text-pine-900 md:text-[52px]">{dest.name}</h1>
            <p className="mt-2 text-[16px] text-pine-600">{dest.tagline} · <span className="text-pine-500">{dest.state}</span></p>
          </div>
          <div className="flex gap-2">
            <SaveButton item={dest} variant="text" />
            <Link to={linkTo.see360(dest.name)} className="inline-flex items-center gap-2 rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13.5px] font-medium text-pine-900 hover:border-pine-900/40">
              <Rotate3d size={16} /> 360° view
            </Link>
          </div>
        </div>

        <Gallery dest={dest} photos={gallery} />

        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_360px]">
          <div className="min-w-0">
            <TabBar items={[
              ['overview', 'Overview'], ['sights', `Things to do (${dest.attractions.length})`],
              ...(local.length || inState.length ? [['experiences', 'Experiences']] : []), ['tips', 'Know before you go'],
            ]} />

            <section id="overview" className="scroll-mt-28 pt-8">
              <h2 className="font-heading text-[24px] font-normal tracking-[-0.03em]">About {dest.name}</h2>
              <p className="mt-3 text-[15.5px] leading-[1.75] text-pine-700">{dest.about}</p>
              <div className="mt-6 flex flex-wrap gap-2">
                {dest.interests.map((k) => {
                  const it = INTERESTS.find((i) => i.key === k);
                  const Icon = interestIcon(k);
                  return it ? (
                    <Link key={k} to={linkTo.interest(k)} className="inline-flex items-center gap-1.5 rounded-full border border-pine-900/15 px-3 py-1.5 text-[13px] text-pine-700 hover:border-pine-900/40">
                      <Icon size={14} /> {it.label}
                    </Link>
                  ) : null;
                })}
              </div>
              <dl className="mt-8 grid gap-5 border-y border-pine-900/10 py-6 sm:grid-cols-3">
                <Fact icon={CalendarDays} label="Best time" value={monthRange(dest.bestMonths) || '—'} />
                <Fact icon={Clock} label="Ideal stay" value={dest.idealDays ? `${dest.idealDays} day${dest.idealDays > 1 ? 's' : ''}` : '—'} />
                <Fact icon={Navigation} label="Getting there" value={dest.gettingThere || '—'} />
              </dl>
            </section>

            <section id="sights" className="scroll-mt-28 pt-10">
              <h2 className="font-heading text-[24px] font-normal tracking-[-0.03em]">Top things to do in {dest.name}</h2>
              <ol className="mt-5 space-y-4">
                {dest.attractions.map((a, i) => <SightRow key={a.slug} att={a} n={i + 1} />)}
              </ol>
            </section>

            {(local.length > 0 || inState.length > 0) && (
              <section id="experiences" className="scroll-mt-28 pt-12">
                <h2 className="font-heading text-[24px] font-normal tracking-[-0.03em]">
                  {local.length ? `Experiences in ${dest.name}` : `Experiences elsewhere in ${dest.state}`}
                </h2>
                <p className="mt-1 text-[14px] text-pine-500">Typical starting prices per person. Safar can check dates and book.</p>
                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  {(local.length ? local : inState).slice(0, 6).map((e) => <ExperienceCard key={e.id} exp={e} dest={local.length ? dest : null} />)}
                </div>
              </section>
            )}

            <section id="tips" className="scroll-mt-28 pt-12">
              <h2 className="font-heading text-[24px] font-normal tracking-[-0.03em]">Know before you go</h2>
              <ul className="mt-4 space-y-3">
                {(dest.tips || []).map((t) => (
                  <li key={t} className="flex gap-3 rounded-2xl bg-white p-4 text-[14.5px] leading-relaxed text-pine-700">
                    <Lightbulb size={18} className="mt-0.5 shrink-0 text-clay-500" /> {t}
                  </li>
                ))}
              </ul>
              <div className="mt-6 rounded-2xl border border-pine-900/10 bg-white p-5">
                <div className="mb-3 text-[13px] font-medium text-pine-800">Best months to visit</div>
                <MonthStrip months={dest.bestMonths} />
              </div>
              {state && (
                <Link to={linkTo.state(state)} className="mt-6 flex items-center justify-between gap-4 rounded-2xl bg-meadow-100 p-5 hover:bg-meadow-200">
                  <div>
                    <div className="text-[12px] uppercase tracking-[0.16em] text-pine-500">Festivals, food & crafts</div>
                    <div className="mt-1 font-heading text-[18px] font-medium text-pine-900">More about {state.name}</div>
                  </div>
                  <MapPin className="text-pine-600" />
                </Link>
              )}
            </section>
          </div>

          <PlanCard dest={dest} />
        </div>
      </div>

      <NearbyGems place={dest.name} state={dest.state} />
      <LiveExperiences city={dest.name} state={dest.state} />
      <LivePlace name={dest.name} state={dest.state} wiki={dest.wiki} title={`${dest.name}: facts, photos & reviews`} />

      {similar.length > 0 && (
        <Section title="Similar places" sub={`If you like ${dest.name}, you'll probably like these`}>
          <Rail itemWidth={280}>{similar.map((d) => <DestinationCard key={d.slug} dest={d} />)}</Rail>
        </Section>
      )}
    </PageShell>
  );
}

const Fact = ({ icon: Icon, label, value }) => (
  <div>
    <dt className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.14em] text-pine-500"><Icon size={14} /> {label}</dt>
    <dd className="mt-1.5 text-[14px] leading-snug text-pine-800">{value}</dd>
  </div>
);

export const TabBar = ({ items }) => (
  <div className="sticky top-[68px] z-20 -mx-5 border-b border-pine-900/10 bg-meadow-50/95 px-5 backdrop-blur sm:mx-0 sm:px-0">
    <div className="scrollbar-hide flex gap-6 overflow-x-auto">
      {items.map(([id, label]) => (
        <a key={id} href={`#${id}`} className="shrink-0 border-b-2 border-transparent py-3.5 text-[14px] font-medium text-pine-600 hover:border-pine-900 hover:text-pine-900">{label}</a>
      ))}
    </div>
  </div>
);

/* ── gallery: one big photo, four small, and a full-screen viewer ─────────── */
export const Gallery = ({ dest, photos }) => {
  const [open, setOpen] = useState(null);
  // with no baked photos yet, show the destination and its sights; each <Photo> fetches its own image
  const tiles = photos.length > 1 ? photos : [
    ...photos,
    ...[dest, ...dest.attractions].filter((it) => !photos.some((p) => p.item === it)).map((it) => ({ item: it, label: it.name })),
  ];
  const canOpen = (p) => Boolean(p?.src);
  const main = tiles[0];
  const rest = tiles.slice(1, 5);
  return (
    <>
      <div className="mt-6 grid h-[300px] gap-2 overflow-hidden rounded-[26px] sm:h-[420px] md:grid-cols-[1.6fr_1fr]">
        <button onClick={() => canOpen(main) && setOpen(0)} className="relative h-full" aria-label={`Open photos of ${dest.name}`}>
          <Photo item={main.item} width={1600} eager className="h-full w-full" showCredit />
        </button>
        <div className="hidden grid-cols-2 grid-rows-2 gap-2 md:grid">
          {[0, 1, 2, 3].map((i) => {
            const p = rest[i];
            return (
              <button key={i} onClick={() => canOpen(p) && setOpen(i + 1)} className="relative h-full overflow-hidden" disabled={!p}>
                <Photo item={p ? p.item : { name: `${dest.name} ${i}`, interests: dest.interests, noFetch: true }} width={720} className="h-full w-full" />
                {p && <span className="absolute bottom-2 left-2 rounded-full bg-black/45 px-2 py-0.5 text-[11px] text-white backdrop-blur">{p.label}</span>}
                {i === 3 && tiles.length > 5 && (
                  <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-pine-950/85 px-3 py-1.5 text-[13px] text-white"><Images size={14} /> {tiles.length}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {open !== null && photos.length > 0 && <Lightbox photos={photos} start={open} onClose={() => setOpen(null)} />}
    </>
  );
};

const Lightbox = ({ photos, start, onClose }) => {
  const [i, setI] = useState(start);
  const p = photos[i];
  React.useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((v) => (v + 1) % photos.length);
      if (e.key === 'ArrowLeft') setI((v) => (v - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [photos.length, onClose]);
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex flex-col bg-pine-950/95 p-4 text-white" onClick={onClose}>
      <div className="flex items-center justify-between">
        <span className="text-[14px]">{p.label} <span className="text-white/50">· {i + 1} / {photos.length}</span></span>
        <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-white/10"><X size={18} /></button>
      </div>
      <div className="flex flex-1 items-center justify-center py-4" onClick={(e) => e.stopPropagation()}>
        <img src={p.src} alt={p.label} className="max-h-[78vh] max-w-full rounded-2xl object-contain" />
      </div>
      <div className="flex items-center justify-between text-[12px] text-white/60" onClick={(e) => e.stopPropagation()}>
        <a href={p.page || '#'} target="_blank" rel="noreferrer" className="hover:text-white">Photo: {p.credit}</a>
        <div className="scrollbar-hide flex max-w-[70%] gap-2 overflow-x-auto">
          {photos.map((ph, k) => (
            <button key={ph.src} onClick={() => setI(k)} className={`h-12 w-16 shrink-0 overflow-hidden rounded-lg ${k === i ? 'ring-2 ring-zest-400' : 'opacity-60'}`}>
              <img src={ph.src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ── one sight in the numbered list ───────────────────────────────────────── */
const SightRow = ({ att, n }) => (
  <li>
    <Link to={linkTo.attraction(att)} className="group flex gap-4 rounded-[22px] border border-pine-900/10 bg-white p-3 transition-colors hover:border-pine-900/30 sm:p-4">
      <Photo item={att} width={480} className="aspect-square w-[110px] shrink-0 rounded-2xl sm:w-[150px]" imgClassName="transition-transform duration-700 group-hover:scale-105" />
      <div className="min-w-0 flex-1 py-1">
        <div className="flex items-center gap-2 text-[12px] text-pine-500">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-pine-900 text-[11px] font-semibold text-white">{n}</span>
          {att.type}{att.unesco && <span className="inline-flex items-center gap-1 text-pine-700"><Award size={12} /> UNESCO</span>}
        </div>
        <h3 className="mt-1.5 font-heading text-[18px] font-medium leading-snug tracking-[-0.02em] text-pine-900 group-hover:underline">{att.name}</h3>
        <p className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-pine-600">{att.about}</p>
        {att.duration && <div className="mt-2 flex items-center gap-1 text-[12.5px] text-pine-500"><Clock size={12} /> {att.duration}</div>}
      </div>
    </Link>
  </li>
);

/* ── the sticky "plan this" card ──────────────────────────────────────────── */
const PlanCard = ({ dest }) => (
  <aside className="lg:sticky lg:top-[132px] lg:self-start">
    <div className="rounded-[26px] border border-pine-900/10 bg-white p-6 shadow-card">
      <div className="text-[12px] uppercase tracking-[0.16em] text-pine-500">Plan a trip to</div>
      <div className="mt-1 font-heading text-[26px] font-medium tracking-[-0.03em] text-pine-900">{dest.name}</div>
      <div className="mt-4"><MonthStrip months={dest.bestMonths} /></div>
      {dest.idealDays && <p className="mt-4 text-[13.5px] text-pine-600">Most people spend <b className="font-medium text-pine-900">{dest.idealDays} day{dest.idealDays > 1 ? 's' : ''}</b> here.</p>}
      <Link to={linkTo.plan(`Plan a ${dest.idealDays || 3}-day trip to ${dest.name}, ${dest.state}`)}
        className="btn-zest mt-5 w-full justify-center py-3 text-[15px] font-medium">
        <MessageSquare size={16} /> Plan with Safar
      </Link>
      <Link to={`/plan-trip?to=${encodeURIComponent(dest.name)}`} className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full border border-pine-900/15 py-3 text-[14px] font-medium text-pine-900 hover:border-pine-900/40">
        <CalendarDays size={15} /> Build a day-by-day plan
      </Link>
      <Link to={linkTo.see360(dest.name)} className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full border border-pine-900/15 py-3 text-[14px] font-medium text-pine-900 hover:border-pine-900/40">
        <Mic size={15} /> Explore with the voice guide
      </Link>
      <ul className="mt-5 space-y-2.5 text-[13px] text-pine-600">
        <li className="flex gap-2"><CalendarDays size={15} className="mt-0.5 shrink-0 text-pine-700" /> Trains, buses and stays checked live when you plan</li>
        <li className="flex gap-2"><MessageSquare size={15} className="mt-0.5 shrink-0 text-pine-700" /> Ask in Hindi, Hinglish or English</li>
      </ul>
    </div>
  </aside>
);
