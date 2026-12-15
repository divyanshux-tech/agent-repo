import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarDays, Languages, Leaf, MapPin, MessageSquare, Palette, PartyPopper, UtensilsCrossed } from 'lucide-react';
import NearbyGems from '../../components/gems/NearbyGems';
import {
  PageShell, Section, Breadcrumbs, Photo, Rail, DestinationCard, AttractionCard, ExperienceCard, MonthStrip, Tag,
  EmptyState, useTopOnChange,
} from '../../components/explore/ui';
import {
  getState, destinationsInState, EXPERIENCES, REGIONS, MONTHS, linkTo, expDestination,
} from '../../data/india';

/* /things-to-do/state/:state — a state or union territory: its places, sights, festivals, food and crafts. */

export default function StatePage() {
  const { state: slug } = useParams();
  useTopOnChange(slug);
  const state = getState(slug);
  if (!state) return <PageShell><EmptyState title="State not found" body="Pick a state from the Things to do page." /></PageShell>;

  const dests = destinationsInState(state);
  const sights = dests.flatMap((d) => d.attractions);
  const topSights = [...sights.filter((a) => a.unesco), ...sights.filter((a) => !a.unesco)].slice(0, 12);
  const exps = EXPERIENCES.filter((e) => (e.state || '').toLowerCase() === state.name.toLowerCase());
  const region = REGIONS.find((r) => r.key === state.region);
  const cover = dests.find((d) => d.iconic) || dests[0] || state;

  return (
    <PageShell>
      <section className="relative">
        <Photo item={cover} width={1920} eager className="h-[380px] md:h-[460px]" />
        <div className="absolute inset-0 bg-gradient-to-t from-pine-950/90 via-pine-950/30 to-pine-950/10" />
        <div className="absolute inset-x-0 bottom-0">
          <div className="mx-auto max-w-[1240px] px-5 pb-10 text-white sm:px-8">
            <div className="text-[12px] text-white/70">
              <Link to={linkTo.home()} className="hover:underline">India</Link> · {region?.label} · {state.type === 'union territory' ? 'Union territory' : 'State'}
            </div>
            <h1 className="mt-2 font-heading text-[42px] font-light leading-none tracking-[-0.045em] md:text-[64px]">{state.name}</h1>
            <p className="mt-3 max-w-[640px] text-[16px] text-white/85">{state.tagline}</p>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-10 grid max-w-[1240px] gap-10 px-5 sm:px-8 lg:grid-cols-[1fr_340px]">
        <div>
          <Breadcrumbs items={[{ label: 'India', to: linkTo.home() }, { label: state.name }]} />
          <p className="mt-5 text-[16px] leading-[1.75] text-pine-700">{state.about}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Tag><MapPin size={12} /> Capital: {state.capital}</Tag>
            {(state.languages || []).length > 0 && <Tag><Languages size={12} /> {state.languages.join(', ')}</Tag>}
            <Tag>{dests.length} destinations · {sights.length} sights</Tag>
          </div>
        </div>
        <aside className="rounded-[26px] border border-pine-900/10 bg-white p-6 shadow-card lg:self-start">
          <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.16em] text-pine-500"><CalendarDays size={14} /> Best time to visit</div>
          <div className="mt-4"><MonthStrip months={state.bestMonths || []} /></div>
          <p className="mt-3 text-[13.5px] text-pine-600">{(state.bestMonths || []).map((m) => MONTHS[m - 1]).join(', ')}</p>
          <Link to={linkTo.plan(`Plan a trip across ${state.name}`)} className="btn-zest mt-5 w-full justify-center py-3 text-[15px] font-medium">
            <MessageSquare size={16} /> Plan {state.name} with Safar
          </Link>
        </aside>
      </div>

      {dests.length > 0 && (
        <Section title={`Places to visit in ${state.name}`}>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {dests.map((d) => <DestinationCard key={d.slug} dest={d} />)}
          </div>
        </Section>
      )}

      {topSights.length > 0 && (
        <Section title={`Top sights in ${state.name}`}>
          <Rail itemWidth={280}>{topSights.map((a) => <AttractionCard key={`${a.destSlug}/${a.slug}`} att={a} />)}</Rail>
        </Section>
      )}

      <NearbyGems state={state.name} title={`Hidden gems in ${state.name}`} />

      {exps.length > 0 && (
        <Section title="Experiences" sub="Typical starting prices per person">
          <Rail itemWidth={300}>{exps.map((e) => <ExperienceCard key={e.id} exp={e} dest={expDestination(e)} />)}</Rail>
        </Section>
      )}

      <Culture state={state} />
    </PageShell>
  );
}

const Culture = ({ state }) => {
  const festivals = state.festivals || [];
  const cuisine = state.cuisine || [];
  const arts = state.arts || [];
  if (!festivals.length && !cuisine.length && !arts.length) return null;
  return (
    <Section title={`Festivals, food & crafts of ${state.name}`} sub="Lunar festivals move each year: confirm dates before you book">
      <div className="grid gap-5 lg:grid-cols-3">
        <CultureCard icon={PartyPopper} title="Festivals">
          {festivals.map((f) => (
            <li key={f.name}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium text-pine-900">{f.name}</span>
                <span className="shrink-0 text-[12px] text-pine-500">{(f.months || []).map((m) => MONTHS[m - 1]).join('–')}</span>
              </div>
              <p className="mt-0.5 text-pine-600">{f.what}</p>
            </li>
          ))}
        </CultureCard>
        <CultureCard icon={UtensilsCrossed} title="What to eat">
          {cuisine.map((c) => (
            <li key={c.dish}>
              <div className="flex items-center gap-2">
                <span className={`h-3 w-3 shrink-0 rounded-sm border-2 ${c.veg ? 'border-green-700' : 'border-red-700'}`}
                  title={c.veg ? 'Vegetarian' : 'Contains meat, fish or egg'} />
                <span className="font-medium text-pine-900">{c.dish}</span>
                {c.veg && <Leaf size={12} className="text-green-700" />}
              </div>
              <p className="mt-0.5 text-pine-600">{c.what}</p>
            </li>
          ))}
        </CultureCard>
        <CultureCard icon={Palette} title="Arts & crafts">
          {arts.map((a) => (
            <li key={a.name}>
              <span className="font-medium text-pine-900">{a.name}</span> <span className="text-[12px] text-pine-500">· {a.kind}</span>
              <p className="mt-0.5 text-pine-600">{a.what}</p>
            </li>
          ))}
        </CultureCard>
      </div>
    </Section>
  );
};

const CultureCard = ({ icon: Icon, title, children }) => (
  <div className="rounded-[26px] border border-pine-900/10 bg-white p-6">
    <div className="flex items-center gap-2 font-heading text-[19px] font-medium text-pine-900"><Icon size={18} className="text-clay-500" /> {title}</div>
    <ul className="mt-4 space-y-4 text-[14px] leading-relaxed">{children}</ul>
  </div>
);
