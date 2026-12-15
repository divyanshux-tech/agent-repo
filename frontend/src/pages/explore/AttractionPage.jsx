import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, CalendarDays, Check, ChevronLeft, Clock, Info, MapPin, MessageSquare, Rotate3d, Sun } from 'lucide-react';
import {
  PageShell, Section, Breadcrumbs, Photo, Rail, AttractionCard, ExperienceCard, SaveButton, MonthStrip, Tag,
  EmptyState, useTopOnChange,
} from '../../components/explore/ui';
import { Gallery, TabBar } from './DestinationPage';
import { LiveExperiences, LivePlace } from '../../components/explore/live';
import {
  getDestination, getAttraction, getState, photoFor, similarAttractions, experiencesFor, linkTo, MONTHS,
} from '../../data/india';

/* /things-to-do/:dest/:attraction — one sight: photos, what it is, what to look for, practical facts. */

export default function AttractionPage() {
  const { dest: destSlug, attraction: slug } = useParams();
  useTopOnChange(`${destSlug}/${slug}`);
  const dest = getDestination(destSlug);
  const att = getAttraction(destSlug, slug);
  if (!dest || !att) {
    return <PageShell><EmptyState title="We couldn't find that sight" body="It may have moved. Have a look at the destination instead." to={dest ? linkTo.dest(dest) : linkTo.home()} cta={dest ? `Things to do in ${dest.name}` : undefined} /></PageShell>;
  }
  const state = getState(dest.stateSlug);
  const others = dest.attractions.filter((a) => a.slug !== att.slug);
  // gallery: this sight first, then the rest of the destination
  const photos = [att, ...others, dest].map((it) => {
    const p = photoFor(it, 1280);
    return p ? { ...p, label: it.name, item: it } : null;
  }).filter((p, i, arr) => p && arr.findIndex((q) => q && q.src === p.src) === i);
  const similar = similarAttractions(att);
  const { local } = experiencesFor(dest);
  const related = local.filter((e) => (e.categories || []).some((c) => att.interests.includes(c)
    || (c === 'trekking' && att.interests.includes('adventure')) || (c === 'cultural' && att.interests.includes('culture'))));

  return (
    <PageShell>
      <div className="mx-auto max-w-[1240px] px-5 pt-6 sm:px-8">
        <Breadcrumbs items={[
          { label: 'India', to: linkTo.home() },
          ...(state ? [{ label: state.name, to: linkTo.state(state) }] : []),
          { label: dest.name, to: linkTo.dest(dest) },
          { label: att.name },
        ]} />
        <Link to={linkTo.dest(dest)} className="mt-4 inline-flex items-center gap-1 text-[14px] text-pine-700 underline-offset-4 hover:underline">
          <ChevronLeft size={16} /> See all things to do in {dest.name}
        </Link>

        <div className="mt-4 flex flex-wrap gap-2">
          {att.unesco && <Tag tone="dark"><Award size={12} /> UNESCO World Heritage</Tag>}
          <Tag>{att.type}</Tag>
          {dest.iconic && <Tag tone="zest">Iconic {dest.name}</Tag>}
        </div>
        <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h1 className="max-w-[820px] font-heading text-[34px] font-normal leading-[1.05] tracking-[-0.04em] text-pine-900 md:text-[46px]">{att.name}</h1>
            <p className="mt-2 flex items-center gap-1.5 text-[15px] text-pine-600"><MapPin size={15} /> {dest.name}, {dest.state}</p>
          </div>
          <div className="flex gap-2">
            <SaveButton item={att} variant="text" />
            <Link to={linkTo.see360(`${att.name}, ${dest.name}`)} className="inline-flex items-center gap-2 rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13.5px] font-medium text-pine-900 hover:border-pine-900/40">
              <Rotate3d size={16} /> 360° view
            </Link>
          </div>
        </div>

        <Gallery dest={att} photos={photos} />

        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_360px]">
          <div className="min-w-0">
            <TabBar items={[['about', 'Overview'], ['look', 'What to look for'], ['facts', 'Good to know'], ['nearby', `More in ${dest.name}`]]} />

            <section id="about" className="scroll-mt-28 pt-8">
              <h2 className="font-heading text-[24px] font-normal tracking-[-0.03em]">About</h2>
              <p className="mt-3 text-[15.5px] leading-[1.75] text-pine-700">{att.about}</p>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {att.duration && <QuickFact icon={Clock} label="Time needed" value={att.duration} />}
                {att.bestTime && <QuickFact icon={Sun} label="Best time of day" value={att.bestTime} />}
                <QuickFact icon={CalendarDays} label="Best months" value={dest.bestMonths.map((m) => MONTHS[m - 1]).join(', ')} />
                <QuickFact icon={MapPin} label="Where" value={`${dest.name}, ${dest.state}`} />
              </ul>
            </section>

            {att.highlights.length > 0 && (
              <section id="look" className="scroll-mt-28 pt-10">
                <h2 className="font-heading text-[24px] font-normal tracking-[-0.03em]">What to look for</h2>
                <ul className="mt-4 space-y-2.5">
                  {att.highlights.map((h) => (
                    <li key={h} className="flex gap-3 text-[15px] leading-relaxed text-pine-700">
                      <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-zest-400 text-pine-950"><Check size={12} strokeWidth={2.5} /></span>{h}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section id="facts" className="scroll-mt-28 pt-10">
              <h2 className="font-heading text-[24px] font-normal tracking-[-0.03em]">Good to know</h2>
              <ul className="mt-4 space-y-3">
                {[...att.goodToKnow, ...(dest.tips || []).slice(0, 2)].map((t) => (
                  <li key={t} className="flex gap-3 rounded-2xl bg-white p-4 text-[14.5px] leading-relaxed text-pine-700">
                    <Info size={18} className="mt-0.5 shrink-0 text-pine-600" /> {t}
                  </li>
                ))}
                {dest.gettingThere && (
                  <li className="flex gap-3 rounded-2xl bg-white p-4 text-[14.5px] leading-relaxed text-pine-700">
                    <MapPin size={18} className="mt-0.5 shrink-0 text-pine-600" /> <span><b className="font-medium text-pine-900">Getting there: </b>{dest.gettingThere}</span>
                  </li>
                )}
              </ul>
            </section>

            {related.length > 0 && (
              <section className="pt-10">
                <h2 className="font-heading text-[24px] font-normal tracking-[-0.03em]">Experiences nearby</h2>
                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  {related.slice(0, 4).map((e) => <ExperienceCard key={e.id} exp={e} dest={dest} />)}
                </div>
              </section>
            )}
          </div>

          <aside className="lg:sticky lg:top-[132px] lg:self-start">
            <div className="rounded-[26px] border border-pine-900/10 bg-white p-6 shadow-card">
              <div className="text-[12px] uppercase tracking-[0.16em] text-pine-500">Plan your visit</div>
              <div className="mt-1 font-heading text-[22px] font-medium leading-tight tracking-[-0.03em] text-pine-900">{att.name}</div>
              <div className="mt-4"><MonthStrip months={dest.bestMonths} /></div>
              <Link to={linkTo.plan(`Plan a visit to ${att.name} in ${dest.name}, ${dest.state}: how to reach, timing and where to stay`)}
                className="btn-zest mt-5 w-full justify-center py-3 text-[15px] font-medium">
                <MessageSquare size={16} /> Plan with Safar
              </Link>
              <Link to={`/plan-trip?to=${encodeURIComponent(dest.name)}`} className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full border border-pine-900/15 py-3 text-[14px] font-medium text-pine-900 hover:border-pine-900/40">
                Build a day-by-day plan
              </Link>
              <Link to={linkTo.see360(`${att.name}, ${dest.name}`)} className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full border border-pine-900/15 py-3 text-[14px] font-medium text-pine-900 hover:border-pine-900/40">
                <Rotate3d size={15} /> See it in 360° with a guide
              </Link>
              {att.duration && <p className="mt-5 flex items-center gap-2 text-[13px] text-pine-600"><Clock size={15} className="text-pine-700" /> Plan for {att.duration}</p>}
            </div>
            {att.wiki && (
              <a href={`https://en.wikipedia.org/wiki/${encodeURIComponent(att.wiki.replace(/ /g, '_'))}`} target="_blank" rel="noreferrer"
                className="mt-3 block rounded-2xl bg-meadow-100 px-5 py-4 text-[13px] text-pine-600 hover:bg-meadow-200">
                Read the full history on Wikipedia →
              </a>
            )}
          </aside>
        </div>
      </div>

      <LivePlace name={att.name} city={dest.name} state={dest.state} wiki={att.wiki} title={`${att.name}: visiting info & reviews`} />
      <LiveExperiences city={dest.name} state={dest.state} q={att.name}
        title={`Tours that include ${att.name}`} />

      <Section title={`More things to do in ${dest.name}`} id="nearby" className="scroll-mt-28">
        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          {others[0] && (
            <Link to={linkTo.attraction(others[0])} className="group overflow-hidden rounded-[26px] border border-pine-900/10 bg-white">
              <Photo item={others[0]} width={960} className="aspect-[16/10]" imgClassName="transition-transform duration-700 group-hover:scale-[1.04]" />
              <div className="p-5">
                <Tag tone="dark">Also in {dest.name}</Tag>
                <h3 className="mt-3 font-heading text-[22px] font-medium tracking-[-0.03em] text-pine-900 group-hover:underline">{others[0].name}</h3>
                <p className="mt-1.5 line-clamp-2 text-[14px] text-pine-600">{others[0].about}</p>
              </div>
            </Link>
          )}
          <div className="space-y-3">
            {others.slice(1, 6).map((a) => (
              <Link key={a.slug} to={linkTo.attraction(a)} className="group flex items-center gap-4 rounded-[22px] border border-pine-900/10 bg-white p-3 hover:border-pine-900/30">
                <Photo item={a} width={320} className="h-[76px] w-[96px] shrink-0 rounded-2xl" />
                <div className="min-w-0">
                  <div className="truncate font-heading text-[16px] font-medium text-pine-900 group-hover:underline">{a.name}</div>
                  <div className="text-[12.5px] text-pine-500">{a.type}{a.duration ? ` · ${a.duration}` : ''}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </Section>

      {similar.length > 0 && (
        <Section title="Similar sights across India">
          <Rail itemWidth={280}>{similar.map((a) => <AttractionCard key={`${a.destSlug}/${a.slug}`} att={a} />)}</Rail>
        </Section>
      )}
    </PageShell>
  );
}

const QuickFact = ({ icon: Icon, label, value }) => (
  <li className="flex gap-3 rounded-2xl border border-pine-900/10 bg-white p-4">
    <Icon size={18} className="mt-0.5 shrink-0 text-pine-700" />
    <div>
      <div className="text-[12px] text-pine-500">{label}</div>
      <div className="mt-0.5 text-[14px] text-pine-900">{value}</div>
    </div>
  </li>
);
