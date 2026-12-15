import React, { useState } from 'react';
import {
  CloudSun, Umbrella, MapPin, BedDouble, Route, Bus, BookOpen, Sparkles, CalendarDays,
  ShieldCheck, Phone, Wallet, Plane, TrainFront, ExternalLink, Orbit, Thermometer, Droplets,
  Wind, Clock, Users, Ticket, Maximize2, Backpack, Compass, Mountain, TrainFront as Station,
  Download, Languages, Volume2, Car, Map as MapIcon, PartyPopper, UtensilsCrossed, Music, ListChecks,
  BellRing, Sunrise, Sunset, AlertTriangle, CheckSquare, Square, Lock, Info, Star,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { downloadItineraryPdf, openPlanPage, tripOf } from './ItineraryPlan';
import MiniMap, { LAYER_COLORS, LINE_COLORS } from './MiniMap';
import { useWikiPhoto } from '../../data/india/wikiPhotos';
import { photoUrl, STANDARD_LABELS } from '../../lib/gems';

/* ── shared bits ─────────────────────────────────────────────────────────── */
const inr = (n) => (n == null ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}`);
const range = (r) => (Array.isArray(r) ? `${inr(r[0])}–${inr(r[1]).slice(1)}` : inr(r));
const dur = (m) => {
  if (m == null) return '—';
  const h = Math.floor(m / 60);
  const mm = Math.round(m % 60);
  return h ? `${h}h ${String(mm).padStart(2, '0')}m` : `${mm}m`;
};
const time = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
};

export const Card = ({ icon: Icon, title, subtitle, children, attribution, className }) => (
  <div className={cn('overflow-hidden rounded-2xl border border-white/[0.07] bg-forest-850/80 backdrop-blur-xl', className)}>
    <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brass-400/10 text-brass-400">
        <Icon className="h-4 w-4" strokeWidth={1.8} />
      </span>
      <div className="min-w-0">
        <div className="truncate text-[13.5px] font-medium text-white/90">{title}</div>
        {subtitle && <div className="truncate text-[11.5px] text-white/45">{subtitle}</div>}
      </div>
    </div>
    <div className="px-4 py-3">{children}</div>
    {attribution?.length > 0 && (
      <div className="border-t border-white/[0.05] px-4 py-2 text-[10.5px] leading-snug text-white/30">{attribution.join(' · ')}</div>
    )}
  </div>
);

const Row = ({ children, className }) => (
  <div className={cn('flex items-center justify-between gap-3 py-2 text-[13px] text-white/80', className)}>{children}</div>
);

const Tag = ({ children, tone = 'muted' }) => (
  <span className={cn(
    'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium',
    tone === 'brass' && 'bg-brass-400/15 text-brass-300',
    tone === 'teal' && 'bg-peacock-500/15 text-peacock-300',
    tone === 'muted' && 'bg-white/[0.06] text-white/55',
  )}>{children}</span>
);

const BookLinks = ({ links }) => (links?.length ? (
  <div className="mt-3 flex flex-wrap gap-2">
    {links.map((l) => (
      <a key={l.url} href={l.url} target="_blank" rel="noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full border border-brass-400/30 px-3 py-1.5 text-[12px] font-medium text-brass-300 transition-colors hover:bg-brass-400/10">
        {l.site} <ExternalLink className="h-3 w-3" />
      </a>
    ))}
  </div>
) : null);

const Empty = ({ children }) => <p className="py-1 text-[13px] text-white/50">{children}</p>;

/* ── cards ───────────────────────────────────────────────────────────────── */
const Weather = ({ data, attribution }) => {
  const cur = data.current || {};
  return (
    <Card icon={CloudSun} title={`Weather · ${data.place?.name || ''}`} subtitle={cur.condition} attribution={attribution}>
      <div className="flex items-end gap-4">
        <div className="font-heading font-semibold text-[40px] leading-none text-white">{cur.temp_c != null ? Math.round(cur.temp_c) : '—'}°</div>
        <div className="grid grid-cols-3 gap-3 pb-1 text-[11.5px] text-white/55">
          <span className="flex items-center gap-1"><Thermometer className="h-3 w-3" />feels {Math.round(cur.feels_like_c ?? 0)}°</span>
          <span className="flex items-center gap-1"><Droplets className="h-3 w-3" />{cur.humidity ?? '—'}%</span>
          <span className="flex items-center gap-1"><Wind className="h-3 w-3" />{Math.round(cur.wind_kmh ?? 0)} km/h</span>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {(data.days || []).slice(0, 5).map((d) => (
          <div key={d.date} className="rounded-xl bg-white/[0.03] px-2 py-2 text-center">
            <div className="text-[10.5px] text-white/40">{new Date(d.date).toLocaleDateString('en-IN', { weekday: 'short' })}</div>
            <div className="mt-1 text-[12.5px] text-white/85">{Math.round(d.max_c)}° <span className="text-white/35">{Math.round(d.min_c)}°</span></div>
            <div className="mt-0.5 flex items-center justify-center gap-0.5 text-[10px] text-peacock-300/80"><Umbrella className="h-2.5 w-2.5" />{d.rain_chance ?? 0}%</div>
          </div>
        ))}
      </div>
      {data.packing?.length > 0 && <p className="mt-3 text-[12px] text-white/55">Pack: {data.packing.join(' · ')}</p>}
    </Card>
  );
};

/* a small square photo: the given image, else (for gems that name a Wikipedia article) a Wikimedia lead image */
const Thumb = ({ src, item, className = 'h-12 w-12 rounded-lg' }) => {
  const live = useWikiPhoto(src || !item?.wiki ? null : item, 330);
  const url = src ? photoUrl(src) : live?.src;
  return url ? <img src={url} alt="" loading="lazy" className={cn('shrink-0 object-cover', className)} /> : null;
};

const Places = ({ data, attribution }) => {
  const items = data.gems || data.results || [];
  const isGems = !!data.gems;
  const title = isGems ? `Hidden gems · ${data.place?.name || ''}` : `${(data.kind || 'places').replace('_', ' ')} near ${data.place?.name || ''}`;
  return (
    <Card icon={isGems ? Sparkles : MapPin} title={title} subtitle={`${items.length} found`} attribution={attribution}>
      {!items.length && <Empty>Nothing mapped here yet.</Empty>}
      <div className="divide-y divide-white/[0.05]">
        {items.slice(0, 8).map((p) => {
          const body = (
            <>
              <Thumb src={p.image} item={p} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate text-[13px] text-white/90">{p.name}</span>
                  {p.distance_km != null && <span className="shrink-0 text-[11px] text-white/40">{p.distance_km} km</span>}
                </div>
                {p.source === 'community' && <div className="mt-0.5 text-[10.5px] text-brass-300">Shared by {p.submitted_by || 'a traveller'}</div>}
                <div className="mt-0.5 line-clamp-2 text-[11.5px] text-white/45">
                  {p.why || [p.type_label, p.cuisine, p.opening_hours].filter(Boolean).join(' · ') || p.description}
                </div>
              </div>
            </>
          );
          return p.url ? (
            <a key={p.name} href={p.url} target="_blank" rel="noreferrer" className="flex gap-3 py-2 hover:bg-white/[0.02]">{body}</a>
          ) : <div key={p.name} className="flex gap-3 py-2">{body}</div>;
        })}
      </div>
      {isGems && (
        <a href="/hidden-gems" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[11.5px] text-brass-300 hover:text-brass-200">
          See all hidden gems, or share one <ExternalLink className="h-3 w-3" />
        </a>
      )}
    </Card>
  );
};

/* travel_diary: the title, story and captions Safar wrote, and a link into Safarnama with the stops filled in. */
const DiaryCard = ({ data }) => (
  <Card icon={Sparkles} title={`Safarnama · ${data.title}`} subtitle={data.ai ? 'Written by Safar' : 'From your stops'}>
    {data.tagline && <div className="text-[11.5px] uppercase tracking-[0.14em] text-brass-300">{data.tagline}</div>}
    {data.story && <p className="mt-1.5 text-[13px] leading-relaxed text-white/80">{data.story}</p>}
    {data.captions?.length > 0 && (
      <ol className="mt-2 space-y-1 text-[12px] text-white/65">
        {data.captions.slice(0, 6).map((c, i) => <li key={`${i}${c}`}><span className="text-white/40">{data.stops?.[i] || `#${i + 1}`}:</span> {c}</li>)}
      </ol>
    )}
    {data.hashtags?.length > 0 && <div className="mt-2 text-[11.5px] text-white/50">{data.hashtags.map((h) => `#${h}`).join(' ')}</div>}
    <a href={data.url || '/safarnama'} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[12px] text-brass-300">Add photos and make the reel <ExternalLink className="h-3 w-3" /></a>
  </Card>
);

/* hidden_gem_details: one traveller-shared place with review, safety checks and local insights */
const GemCard = ({ data, attribution }) => {
  if (!data.found) {
    return (
      <Card icon={Sparkles} title={`Hidden gems · ${data.place}`} subtitle="Not shared yet">
        <Empty>No traveller has shared {data.place} on Safar yet.</Empty>
        <a href="/hidden-gems/share" target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12px] text-brass-300">Been there? Share it <ExternalLink className="h-3 w-3" /></a>
      </Card>
    );
  }
  const g = data.gem;
  const st = g.safety?.standards || {};
  const photos = (g.photos || []).map((p) => p.url);
  return (
    <Card icon={Sparkles} title={g.name} subtitle={`${g.state} · ${g.source === 'community' ? `shared by ${g.submitted_by || 'a traveller'}` : "Safar's pick"}`} attribution={attribution}>
      <div className="flex gap-1.5">
        {photos.length ? photos.slice(0, 3).map((u) => <Thumb key={u} src={u} className="h-20 flex-1 rounded-xl" />)
          : <Thumb item={g} className="h-24 w-full rounded-xl" />}
      </div>
      {g.tagline && <p className="mt-3 text-[13px] text-white/85">{g.tagline}</p>}
      {g.review?.text && (
        <p className="mt-2 text-[12px] italic leading-relaxed text-white/55">
          “{g.review.text}” <span className="not-italic text-brass-300">{'★'.repeat(g.review.rating || 0)}</span>
        </p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px]">
        <div className="rounded-lg bg-white/[0.04] px-2 py-1.5 text-white/70"><ShieldCheck className="mr-1 inline h-3 w-3 text-brass-300" />Safety {g.safety?.rating}/5</div>
        {Object.entries(STANDARD_LABELS).map(([k, l]) => st[k] && (
          <div key={k} className="rounded-lg bg-white/[0.04] px-2 py-1.5 text-white/60">{l.label}: <span className="text-white/85">{l[st[k]]}</span></div>
        ))}
        {st.medical_km != null && <div className="rounded-lg bg-white/[0.04] px-2 py-1.5 text-white/60">Medical help: <span className="text-white/85">~{st.medical_km} km</span></div>}
      </div>
      {st.permit && <p className="mt-2 text-[11.5px] text-brass-200">Permit: {st.permit}</p>}
      {g.local_insights?.[0] && <p className="mt-2 text-[11.5px] text-white/55">Local tip: {g.local_insights[0]}</p>}
      <a href={`/hidden-gems/${g.slug}`} target="_blank" rel="noreferrer"
        className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-brass-400/30 px-3 py-1.5 text-[12px] font-medium text-brass-300 hover:bg-brass-400/10">
        Full page: things to do, map & insights <ExternalLink className="h-3 w-3" />
      </a>
    </Card>
  );
};

const Stays = ({ data, attribution }) => (
  <Card icon={BedDouble} title={`Stays · ${data.place?.name || ''}`}
    subtitle={`${data.travellers} ${data.travellers === 1 ? 'traveller' : 'travellers'} · ${data.nights} night${data.nights > 1 ? 's' : ''}`}
    attribution={attribution}>
    <div className="mb-2 text-[11px] uppercase tracking-[0.14em] text-white/35">Best value for your group</div>
    <div className="space-y-1.5">
      {(data.comparison || []).map((c) => (
        <div key={c.type} className={cn('flex items-center justify-between rounded-xl px-3 py-2', c.best_value ? 'bg-brass-400/10' : 'bg-white/[0.03]')}>
          <div>
            <div className="text-[13px] text-white/90">{c.label} {c.best_value && <Tag tone="brass">best value</Tag>}</div>
            <div className="text-[11px] text-white/40">{c.units} {c.unit}{c.units > 1 ? 's' : ''} · total ~{range(c.total_inr)}</div>
          </div>
          <div className="text-right text-[12.5px] text-white/80">~{range(c.per_person_per_night_inr)}<div className="text-[10.5px] text-white/35">per person / night</div></div>
        </div>
      ))}
    </div>
    {data.results?.length > 0 && (
      <>
        <div className="mb-1 mt-4 text-[11px] uppercase tracking-[0.14em] text-white/35">Places to stay nearby</div>
        <div className="divide-y divide-white/[0.05]">
          {data.results.slice(0, 6).map((s) => (
            <Row key={s.name}>
              <span className="min-w-0 truncate">{s.name}</span>
              <span className="flex shrink-0 items-center gap-2 text-[11px] text-white/40">{s.type_label}{s.stars && <Tag>{s.stars}★</Tag>}</span>
            </Row>
          ))}
        </div>
      </>
    )}
    <p className="mt-2 text-[11px] text-white/35">{data.note}</p>
    <BookLinks links={data.book} />
  </Card>
);

const RouteCard = ({ data, attribution }) => (
  <Card icon={Route} title={`${data.origin?.name} → ${data.destination?.name}`}
    subtitle={`${Math.round(data.distance_km)} km${data.road ? ` · ${dur(data.road.duration_min)} drive` : ''}`} attribution={attribution}>
    <div className="divide-y divide-white/[0.05]">
      {(data.modes || []).map((m) => (
        <Row key={m.mode}>
          <span className="flex min-w-0 items-center gap-2 capitalize">
            <span className="truncate">{m.mode}</span>
            {m.cheapest && <Tag tone="brass">cheapest</Tag>}
            {m.fastest && <Tag tone="teal">fastest</Tag>}
          </span>
          <span className="shrink-0 text-right text-[12px] text-white/60">{dur(m.time_min)} · ~{range(m.cost_inr)}</span>
        </Row>
      ))}
    </div>
    <p className="mt-1 text-[11px] text-white/35">Costs are typical ranges, not live fares.</p>
  </Card>
);

const BusRoutes = ({ data, attribution }) => {
  const routes = data.routes || [];
  const lines = routes.filter((r) => r.line?.length).slice(0, 3)
    .map((r, i) => ({ points: r.line, color: LINE_COLORS[i], label: `Route ${r.route || r.name}` }));
  const pins = [
    ...(data.place ? [{ ...data.place, lon: data.place.lon, layer: 'start', big: true, name: data.place.name }] : []),
    ...(data.to ? [{ ...data.to, layer: 'end', big: true, name: data.to.name }] : []),
    ...(data.stops || []).slice(0, 8).map((s) => ({ ...s, layer: 'stop', info: `${s.metres} m away` })),
    ...(data.dest_stops || []).map((s) => ({ ...s, layer: 'stop' })),
  ];
  const title = data.to ? `${data.place?.name} → ${data.to.name}` : `Buses near ${data.place?.name || ''}`;
  return (
    <Card icon={Bus} title={title} subtitle={data.to ? `${routes.length} direct route${routes.length === 1 ? '' : 's'}` : 'Routes and nearest stops'} attribution={attribution}>
      <MiniMap pins={pins} lines={lines} center={data.place} height={200} />
      {data.stops?.[0] && (
        <p className="mt-2 text-[12px] text-white/60">Nearest stop: <span className="text-white/85">{data.stops[0].name}</span> · {data.stops[0].metres} m</p>
      )}
      {!routes.length && <Empty>{data.to ? 'No direct bus mapped between these two — you may need to change, or take an auto.' : 'No bus routes mapped here.'}</Empty>}
      <div className="mt-1 divide-y divide-white/[0.05]">
        {routes.slice(0, 10).map((r, i) => (
          <Row key={`${r.route}-${r.name}-${i}`}>
            <span className="flex min-w-0 items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.line?.length && i < 3 ? LINE_COLORS[i] : 'rgba(255,255,255,0.15)' }} />
              <Tag tone="brass">{r.route || 'Bus'}</Tag>
              <span className="truncate">{r.from && r.to ? `${r.from} → ${r.to}` : r.name}</span>
            </span>
            <a href={r.osm_url} target="_blank" rel="noreferrer" className="shrink-0 text-[11px] text-white/35 hover:text-white/70">{r.operator || 'map'}</a>
          </Row>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-white/35">{data.note || 'Route map, not a live timetable.'}</p>
    </Card>
  );
};

/* ── cab: open Uber / Ola with pickup and drop already filled in ─────────── */
const Cab = ({ data, attribution }) => (
  <Card icon={Car} title={`${data.pickup?.name} → ${data.drop?.name}`}
    subtitle={`${Math.round(data.distance_km)} km · about ${dur(data.minutes)} by road`} attribution={attribution}>
    <MiniMap pins={[{ ...data.pickup, layer: 'start', big: true, info: 'Pickup' }, { ...data.drop, layer: 'end', big: true, info: 'Drop' }]}
      lines={data.line ? [{ points: data.line, label: 'Road route' }] : []} height={170} />
    <div className="mt-2.5 divide-y divide-white/[0.05]">
      {(data.rides || []).map((r) => (
        <Row key={r.ride}>
          <span className="flex min-w-0 items-center gap-2"><span className="truncate">{r.ride}</span><span className="text-[11px] text-white/35">{r.seats} seat{r.seats > 1 ? 's' : ''}</span></span>
          <span className="shrink-0 text-[12.5px] text-white/80">~{range(r.fare_inr)}</span>
        </Row>
      ))}
    </div>
    <div className="mt-3 flex flex-wrap gap-2">
      {(data.links || []).map((l) => (
        <a key={l.site} href={l.url} target="_blank" rel="noreferrer" title={l.note || 'Pickup and drop filled in'}
          className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors',
            l.prefilled ? 'bg-brass-400 text-forest-950 hover:bg-brass-300' : 'border border-brass-400/30 text-brass-300 hover:bg-brass-400/10')}>
          {l.site} <ExternalLink className="h-3 w-3" />
        </a>
      ))}
    </div>
    <p className="mt-2 text-[11px] text-white/40">Filled buttons open the app with pickup and drop set; you confirm and pay there.</p>
    {(data.tips || []).map((t) => <p key={t} className="mt-1 flex gap-1.5 text-[11.5px] text-white/50"><ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-peacock-300" />{t}</p>)}
    <p className="mt-1 text-[11px] text-white/30">{data.note}</p>
  </Card>
);

/* ── live map of a place ─────────────────────────────────────────────────── */
const MapCard = ({ data, attribution }) => {
  const [hidden, setHidden] = useState(() => new Set());
  const pins = (data.pins || []).filter((p) => !hidden.has(p.layer));
  const toggle = (l) => setHidden((h) => { const n = new Set(h); if (n.has(l)) n.delete(l); else n.add(l); return n; });
  return (
    <Card icon={MapIcon} title={`Map · ${data.center?.name || ''}`} subtitle={`${data.pins?.length || 0} places`} attribution={attribution}>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {(data.layers || []).map((l) => (
          <button key={l} onClick={() => toggle(l)} className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] capitalize',
            hidden.has(l) ? 'border-white/10 text-white/35' : 'border-white/15 text-white/80')}>
            <span className="h-2 w-2 rounded-full" style={{ background: LAYER_COLORS[l] }} /> {l} {data.counts?.[l] ?? ''}
          </button>
        ))}
      </div>
      <MiniMap pins={pins} center={data.center} height={260} />
      {!data.pins?.length && <Empty>Nothing mapped here yet.</Empty>}
    </Card>
  );
};

/* ── culture: festivals, food, dance, music, crafts ──────────────────────── */
const CULTURE_TABS = [['festivals', 'Festivals', PartyPopper], ['food', 'Food', UtensilsCrossed], ['arts', 'Dance & arts', Music], ['activities', 'Things to do', Compass]];
const Culture = ({ data, attribution }) => {
  const tabs = CULTURE_TABS.filter(([k]) => data[k]?.length);
  const [tab, setTab] = useState(tabs[0]?.[0]);
  const now = (data.festivals || []).filter((f) => f.this_month);
  return (
    <Card icon={PartyPopper} title={`Culture · ${data.place?.name || ''}`}
      subtitle={[data.state, now.length ? `${now.length} festival${now.length > 1 ? 's' : ''} in ${data.month}` : null].filter(Boolean).join(' · ')}
      attribution={attribution}>
      <div className="mb-2.5 flex gap-1 overflow-x-auto">
        {tabs.map(([k, label, Icon]) => (
          <button key={k} onClick={() => setTab(k)} className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px]',
            tab === k ? 'bg-brass-400/15 text-brass-200' : 'text-white/55 hover:bg-white/[0.04]')}>
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>
      {tab === 'festivals' && (
        <div className="space-y-2">
          {data.festivals.slice(0, 6).map((f) => (
            <div key={f.name} className={cn('rounded-xl px-3 py-2', f.this_month ? 'bg-brass-400/10' : 'bg-white/[0.03]')}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-white/90">{f.name}</span>
                <span className="flex shrink-0 items-center gap-1.5">{f.this_month && <Tag tone="brass">in {data.month}</Tag>}<span className="text-[10.5px] text-white/40">{f.months_named?.join(', ')}</span></span>
              </div>
              <div className="mt-0.5 text-[11.5px] leading-snug text-white/55">{f.what}</div>
            </div>
          ))}
          <p className="text-[11px] text-white/35">Lunar festivals move each year — confirm exact dates before you book.</p>
        </div>
      )}
      {tab === 'food' && (
        <div className="divide-y divide-white/[0.05]">
          {data.food.map((d) => (
            <div key={d.dish} className="flex gap-2.5 py-2">
              <span className={cn('mt-1 grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border', d.veg ? 'border-peacock-400' : 'border-rani-400')}>
                <span className={cn('h-1.5 w-1.5 rounded-full', d.veg ? 'bg-peacock-400' : 'bg-rani-400')} />
              </span>
              <div><div className="text-[13px] text-white/90">{d.dish}</div><div className="text-[11.5px] text-white/50">{d.what}</div></div>
            </div>
          ))}
        </div>
      )}
      {tab === 'arts' && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {data.arts.map((a) => (
            <div key={a.name} className="rounded-xl bg-white/[0.03] px-3 py-2">
              <div className="flex items-center justify-between gap-2"><span className="text-[13px] text-white/90">{a.name}</span><Tag tone={a.kind === 'dance' ? 'brass' : 'teal'}>{a.kind}</Tag></div>
              <div className="mt-0.5 text-[11.5px] leading-snug text-white/50">{a.what}</div>
            </div>
          ))}
        </div>
      )}
      {tab === 'activities' && (
        <ul className="space-y-1.5">
          {data.activities.map((a) => (
            <li key={a.name} className="text-[12.5px] text-white/80"><span className="text-white/90">{a.name}</span>{a.what && <span className="text-white/45"> — {a.what}</span>}</li>
          ))}
        </ul>
      )}
    </Card>
  );
};

/* ── pre-trip checklist, ticked items remembered per destination ─────────── */
const Checklist = ({ data, attribution }) => {
  const store = `nura.checklist.${(data.destination || '').toLowerCase()}`;
  const [done, setDone] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(store) || '[]')); } catch { return new Set(); }
  });
  const flip = (id) => setDone((d) => {
    const n = new Set(d);
    if (n.has(id)) n.delete(id); else n.add(id);
    localStorage.setItem(store, JSON.stringify([...n]));
    return n;
  });
  const total = (data.sections || []).reduce((s, x) => s + x.items.length, 0);
  const ticked = (data.sections || []).reduce((s, x) => s + x.items.filter((i) => done.has(i.id)).length, 0);
  return (
    <Card icon={ListChecks} title={`Checklist · ${data.destination}`}
      subtitle={`${ticked} of ${total} done${data.month ? ` · ${data.month}` : ''}${data.elevation_m >= 2500 ? ` · ${Math.round(data.elevation_m)} m altitude` : ''}`}
      attribution={attribution}>
      <div className="mb-3 h-1 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full bg-brass-400 transition-all" style={{ width: `${total ? (ticked / total) * 100 : 0}%` }} /></div>
      <div className="space-y-3">
        {(data.sections || []).map((s) => (
          <div key={s.title}>
            <div className="mb-1 text-[10.5px] uppercase tracking-[0.16em] text-white/35">{s.title}</div>
            {s.items.map((i) => (
              <button key={i.id} onClick={() => flip(i.id)} className="flex w-full items-start gap-2.5 py-1 text-left">
                {done.has(i.id) ? <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-brass-400" /> : <Square className="mt-0.5 h-4 w-4 shrink-0 text-white/30" />}
                <span className={cn('text-[12.5px] leading-snug', done.has(i.id) ? 'text-white/40 line-through' : /permit|registration/i.test(i.text) ? 'text-brass-200' : 'text-white/80')}>{i.text}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <a href="/vault" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-[12px] text-brass-300 hover:text-brass-200">
        <Lock className="h-3.5 w-3.5" /> Keep tickets and IDs in your document vault
      </a>
      <a href={`/checklist?to=${encodeURIComponent(data.destination || '')}${data.days ? `&days=${data.days}` : ''}`} target="_blank" rel="noreferrer"
        className="mt-1.5 flex items-center gap-1.5 text-[12px] text-brass-300 hover:text-brass-200">
        <ListChecks className="h-3.5 w-3.5" /> Build the full packing list (weights, quantities, print, WhatsApp)
      </a>
    </Card>
  );
};

/* ── alerts: weather, train delay, flight status ─────────────────────────── */
const Alerts = ({ data, attribution }) => {
  const t = data.train;
  const f = data.flight;
  const alerts = data.alerts || [];
  return (
    <Card icon={BellRing} title={`Trip alerts${data.place?.name ? ` · ${data.place.name}` : ''}`}
      subtitle={alerts.some((a) => a.level === 'warning') ? 'Heads up' : 'All looks fine'} attribution={attribution}>
      {t && (
        <div className="mb-2 rounded-xl bg-white/[0.03] px-3 py-2">
          <div className="flex items-center gap-2 text-[13px] text-white/90"><TrainFront className="h-3.5 w-3.5 text-brass-400" />{t.train_number} {t.train_name || ''}</div>
          {t.error ? <div className="mt-0.5 text-[11.5px] text-white/45">Live status unavailable: {t.error}</div> : (
            <div className="mt-0.5 text-[12px] text-white/65">
              {t.delay_min ? <span className="text-rani-400">{t.delay_min} min late</span> : <span className="text-peacock-300">On time</span>}
              {t.at && <> · near {t.at}</>}{t.updated && <span className="text-white/35"> · {t.updated}</span>}
            </div>
          )}
        </div>
      )}
      {f && (
        <div className="mb-2 rounded-xl bg-white/[0.03] px-3 py-2">
          <div className="flex items-center gap-2 text-[13px] text-white/90"><Plane className="h-3.5 w-3.5 text-brass-400" />{f.flight} {f.airline || ''}</div>
          {f.error ? <div className="mt-0.5 text-[11.5px] text-white/45">Status unavailable: {f.error}</div> : (
            <div className="mt-0.5 text-[12px] capitalize text-white/65">
              {f.status || 'scheduled'}{f.delay_min ? <span className="text-rani-400"> · {f.delay_min} min late</span> : null}
              {f.terminal && <> · T{f.terminal}</>}{f.gate && <> · gate {f.gate}</>}
            </div>
          )}
        </div>
      )}
      {alerts.map((a, i) => (
        <div key={i} className="flex gap-2.5 py-1.5">
          {a.level === 'warning' ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rani-400" /> : <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-peacock-300" />}
          <div className="text-[12.5px] leading-snug text-white/80">
            {a.date && <span className="text-white/45">{new Date(a.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })} · </span>}{a.what}
          </div>
        </div>
      ))}
      {data.place && !alerts.length && !data.forecast_too_far && <Empty>No severe weather forecast for your dates.</Empty>}
      {data.forecast_too_far && <Empty>Your trip is more than two weeks away — check again closer to the date for a forecast.</Empty>}
    </Card>
  );
};

/* ── best time to visit ──────────────────────────────────────────────────── */
const Timing = ({ data, attribution }) => (
  <Card icon={Clock} title={`When to visit · ${data.place?.name || ''}`} subtitle={data.opening_hours ? `Open: ${data.opening_hours}` : 'Time of day and season'} attribution={attribution}>
    <p className="text-[13px] leading-relaxed text-white/80">{data.time_of_day}</p>
    {data.sun?.sunrise && (
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="flex items-center gap-2 rounded-xl bg-white/[0.03] px-3 py-2 text-[12.5px] text-white/80"><Sunrise className="h-4 w-4 text-brass-400" /> {data.sun.sunrise}</div>
        <div className="flex items-center gap-2 rounded-xl bg-white/[0.03] px-3 py-2 text-[12.5px] text-white/80"><Sunset className="h-4 w-4 text-clay-400" /> {data.sun.sunset}</div>
      </div>
    )}
    {data.best_months?.length > 0 && <p className="mt-3 text-[12px] text-white/55">Best months: <span className="text-brass-300">{data.best_months.join(', ')}</span></p>}
    {data.hot_months?.length > 0 && <p className="mt-1 text-[12px] text-white/45">Very hot: {data.hot_months.join(', ')}</p>}
    {data.wet_months?.length > 0 && <p className="mt-1 text-[12px] text-white/45">Rainiest: {data.wet_months.join(', ')}</p>}
    <ul className="mt-2.5 space-y-1">
      {(data.crowds || []).map((c) => <li key={c} className="flex gap-2 text-[12px] text-white/60"><Users className="mt-0.5 h-3 w-3 shrink-0 text-white/35" />{c}</li>)}
    </ul>
  </Card>
);

/* ── trains: live IRCTC data ─────────────────────────────────────────────── */
const statusTone = (s) => {
  const t = String(s || '').toUpperCase();
  if (/CNF|CONFIRM|AVAILABLE|AVL/.test(t)) return 'text-peacock-300';
  if (/RAC/.test(t)) return 'text-brass-300';
  if (/WL|WAIT|REGRET|NOT AVAIL|CAN/.test(t)) return 'text-rani-400';
  return 'text-white/80';
};

const TrainStatus = ({ data, attribution }) => (
  <Card icon={TrainFront} title={`${data.train_number} · ${data.train_name || 'Train'}`}
    subtitle={[data.source, data.destination].filter(Boolean).join(' → ') || 'Live running status'} attribution={attribution}>
    <div className="flex items-end justify-between gap-3">
      <div>
        <div className="text-[11px] uppercase tracking-[0.14em] text-white/35">Now</div>
        <div className="text-[15px] text-white/90">{data.at || 'Position not reported yet'}</div>
      </div>
      <div className={cn('shrink-0 text-right text-[18px] font-medium', data.delay_min ? 'text-rani-400' : 'text-peacock-300')}>
        {data.delay_min ? `${data.delay_min} min late` : 'On time'}
      </div>
    </div>
    {data.status && <p className="mt-1.5 text-[12px] text-white/55">{data.status}</p>}
    {data.next?.length > 0 && (
      <div className="mt-3 border-l border-dashed border-white/15 pl-3">
        {data.next.map((s, i) => (
          <div key={`${s.code}-${i}`} className="relative flex items-center justify-between gap-3 py-1 text-[12.5px]">
            <span className="absolute -left-[16px] h-1.5 w-1.5 rounded-full bg-brass-400" />
            <span className="truncate text-white/80">{s.name}</span>
            <span className="shrink-0 text-white/50">{s.arrives || s.departs}{s.platform ? ` · PF ${s.platform}` : ''}</span>
          </div>
        ))}
      </div>
    )}
    {(data.updated || data.eta_destination) && (
      <p className="mt-2 text-[11px] text-white/35">{data.eta_destination ? `Reaches destination ~${data.eta_destination}` : ''}{data.updated ? ` · ${data.updated}` : ''}</p>
    )}
  </Card>
);

const Pnr = ({ data, attribution }) => (
  <Card icon={Ticket} title={`${data.train_number || ''} · ${data.train_name || 'PNR status'}`}
    subtitle={[data.date, data.class, data.chart_prepared ? 'Chart prepared' : 'Chart not prepared'].filter(Boolean).join(' · ')} attribution={attribution}>
    {data.cancelled && <p className="mb-2 rounded-lg bg-rani-500/15 px-3 py-1.5 text-[12.5px] text-rani-400">This train is marked cancelled.</p>}
    <div className="flex items-center justify-between gap-3 text-[12.5px]">
      <div><div className="text-white/35">From</div><div className="text-white/85">{data.from || '—'}</div>{data.departs && <div className="text-white/45">{data.departs}</div>}</div>
      <Route className="h-4 w-4 text-white/25" />
      <div className="text-right"><div className="text-white/35">To</div><div className="text-white/85">{data.to || '—'}</div>{data.arrives && <div className="text-white/45">{data.arrives}</div>}</div>
    </div>
    <div className="mt-3 divide-y divide-white/[0.05]">
      {(data.passengers || []).map((p) => (
        <Row key={p.n}>
          <span className="text-white/55">Passenger {p.n}</span>
          <span className="flex items-center gap-2 text-right">
            {p.booking && p.booking !== p.now && <span className="text-[11px] text-white/35 line-through">{p.booking}</span>}
            <span className={cn('font-medium', statusTone(p.now))}>{p.now || p.booking || '—'}</span>
            {(p.coach || p.berth) && !String(p.now || '').includes(String(p.coach || '')) && <Tag>{[p.coach, p.berth].filter(Boolean).join(' / ')}</Tag>}
          </span>
        </Row>
      ))}
    </div>
    {data.fare && <p className="mt-2 text-[11.5px] text-white/45">Fare {inr(data.fare)}</p>}
  </Card>
);

const Schedule = ({ data, attribution }) => {
  const [all, setAll] = useState(false);
  const stops = data.stops || [];
  const shown = all ? stops : stops.slice(0, 8);
  return (
    <Card icon={Clock} title={`${data.train_number} · ${data.train_name || 'Timetable'}`}
      subtitle={[`${stops.length} stops`, Array.isArray(data.runs_on) ? data.runs_on.join(' ') : data.runs_on].filter(Boolean).join(' · ')} attribution={attribution}>
      <div className="divide-y divide-white/[0.05]">
        {shown.map((s, i) => (
          <div key={`${s.code}-${i}`} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 py-1.5 text-[12.5px]">
            <span className="min-w-0 truncate text-white/85">{s.name} <span className="text-white/35">{s.code}</span></span>
            <span className="text-white/55">{s.arrives && s.arrives !== s.departs ? `${s.arrives} → ` : ''}{s.departs || s.arrives}</span>
            <span className="w-14 text-right text-[11px] text-white/35">{s.day ? `day ${s.day}` : ''}{s.km != null ? ` ${s.km}km` : ''}</span>
          </div>
        ))}
      </div>
      {stops.length > 8 && <button onClick={() => setAll((a) => !a)} className="mt-2 text-[12px] text-brass-300 hover:text-brass-200">{all ? 'Show fewer' : `All ${stops.length} stops`}</button>}
    </Card>
  );
};

const Seats = ({ data, attribution }) => (
  <Card icon={Users} title={`${data.train_number} · ${data.train_name || 'Seat availability'}`}
    subtitle={`${data.from} → ${data.to} · ${data.class} · ${({ GN: 'General', TQ: 'Tatkal', PT: 'Premium tatkal', LD: 'Ladies', SS: 'Senior' })[data.quota] || data.quota}`} attribution={attribution}>
    <div className="divide-y divide-white/[0.05]">
      {(data.days || []).slice(0, 6).map((d, i) => (
        <Row key={`${d.date}-${i}`}>
          <span className="text-white/60">{d.date}</span>
          <span className="flex items-center gap-2">
            <span className={cn('font-medium', statusTone(d.status))}>{d.status || '—'}</span>
            {d.chance && <Tag>{d.chance}</Tag>}
            {d.fare && <span className="text-[12px] text-white/50">{inr(d.fare)}</span>}
          </span>
        </Row>
      ))}
    </div>
    <BookLinks links={[{ site: 'Book on IRCTC', url: data.book }]} />
  </Card>
);

const Fare = ({ data, attribution }) => {
  const by = (q) => (data.fares || []).filter((f) => f.quota === q && f.fare_inr);
  return (
    <Card icon={Wallet} title={`${data.train_number} · ${data.train_name || 'Fares'}`} subtitle={`${data.from_name || data.from} → ${data.to_name || data.to}`} attribution={attribution}>
      {['general', 'tatkal'].map((q) => by(q).length > 0 && (
        <div key={q} className="mb-2">
          <div className="mb-1 text-[10.5px] uppercase tracking-[0.16em] text-white/35">{q}</div>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {by(q).map((f) => (
              <div key={f.class} className="rounded-xl bg-white/[0.03] px-2.5 py-2 text-center">
                <div className="text-[11px] text-white/45">{f.class}</div>
                <div className="text-[13.5px] text-white/90">{inr(f.fare_inr)}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
      {!by('general').length && !by('tatkal').length && <Empty>No fares returned for this journey.</Empty>}
    </Card>
  );
};

const StationBoard = ({ data, attribution }) => (
  <Card icon={Station} title={`${data.station_name || data.station} (${data.station})`}
    subtitle={data.live ? `Live · next ${data.hours} hours` : `${data.trains?.length || 0} trains stop here`} attribution={attribution}>
    {!data.trains?.length && <Empty>No trains listed.</Empty>}
    <div className="max-h-80 divide-y divide-white/[0.05] overflow-y-auto">
      {(data.trains || []).slice(0, 30).map((t, i) => (
        <div key={`${t.train_number}-${i}`} className="flex items-center justify-between gap-3 py-1.5 text-[12.5px]">
          <span className="min-w-0">
            <span className="block truncate text-white/85"><span className="text-brass-300">{t.train_number}</span> {t.train_name}</span>
            {(t.from || t.to) && <span className="block truncate text-[11px] text-white/35">{[t.from, t.to].filter(Boolean).join(' → ')}</span>}
          </span>
          <span className="shrink-0 text-right text-white/55">
            {t.arrives || t.departs}{t.platform ? <span className="block text-[11px] text-white/35">PF {t.platform}</span> : null}
            {t.delay ? <span className="block text-[11px] text-rani-400">{t.delay}</span> : null}
          </span>
        </div>
      ))}
    </div>
  </Card>
);

const RailLookup = ({ data, attribution }) => (
  <Card icon={data.kind === 'station' ? Station : TrainFront} title={`“${data.query}”`} subtitle={data.kind === 'station' ? 'Stations' : 'Trains'} attribution={attribution}>
    {!data.results?.length && <Empty>No matches.</Empty>}
    <div className="divide-y divide-white/[0.05]">
      {(data.results || []).map((r, i) => (
        <Row key={i}>
          <span className="truncate">{r.name || r.train_name}</span>
          <span className="shrink-0 font-medium text-brass-300">{r.code || r.train_number}{r.state ? <span className="ml-2 text-[11px] font-normal text-white/35">{r.state}</span> : null}</span>
        </Row>
      ))}
    </div>
  </Card>
);

/* ── a link to a vault document (shown when the browser blocks the new tab) ─ */
const DocLink = ({ data }) => (
  <Card icon={Lock} title={data.name || 'Your document'} subtitle="From your document vault">
    <a href={data.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-brass-400 px-3.5 py-1.5 text-[12.5px] font-medium text-forest-950">
      Open in vault <ExternalLink className="h-3.5 w-3.5" />
    </a>
    <p className="mt-2 text-[11px] text-white/40">You'll enter your vault passcode to see it.</p>
  </Card>
);

const Guide = ({ data, attribution }) => {
  const [tab, setTab] = useState('see');
  const tabs = ['see', 'do', 'eat', 'buy'].filter((k) => data[k]?.length);
  return (
    <Card icon={BookOpen} title={data.title} subtitle={data.best_months?.length ? `Best: ${data.best_months.join(', ')}` : 'Travel guide'} attribution={attribution}>
      <p className="line-clamp-3 text-[12.5px] leading-relaxed text-white/60">{data.intro}</p>
      {tabs.length > 0 && (
        <>
          <div className="mt-3 flex gap-1">
            {tabs.map((k) => (
              <button key={k} onClick={() => setTab(k)}
                className={cn('rounded-full px-3 py-1 text-[11.5px] capitalize transition-colors', tab === k ? 'bg-brass-400 text-forest-950' : 'text-white/50 hover:text-white/80')}>
                {k}
              </button>
            ))}
          </div>
          <div className="mt-2 divide-y divide-white/[0.05]">
            {(data[tab] || []).slice(0, 6).map((p) => (
              <div key={p.name} className="py-2">
                <div className="text-[13px] text-white/90">{p.name} {p.price && <span className="text-[11px] text-white/40">· {p.price}</span>}</div>
                {p.description && <div className="mt-0.5 line-clamp-2 text-[11.5px] text-white/45">{p.description}</div>}
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
};

const Season = ({ data, attribution }) => {
  const months = data.climate?.months || [];
  const maxRain = Math.max(1, ...months.map((m) => m.rain_mm));
  return (
    <Card icon={CalendarDays} title={`When to visit ${data.place}`}
      subtitle={data.climate?.best_months?.length ? `Best: ${data.climate.best_months.join(', ')}` : 'Monthly climate'} attribution={attribution}>
      <div className="flex h-28 items-end gap-1">
        {months.map((m) => (
          <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
            <div className="text-[9.5px] text-white/45">{Math.round(m.high_c)}°</div>
            <div className="relative w-full flex-1 overflow-hidden rounded-md bg-white/[0.03]">
              <div className="absolute inset-x-0 bottom-0 bg-peacock-500/30" style={{ height: `${(m.rain_mm / maxRain) * 100}%` }} />
              {m.comfortable && <div className="absolute inset-x-0 top-0 h-1 bg-brass-400" />}
            </div>
            <div className={cn('text-[10px]', m.comfortable ? 'text-brass-300' : 'text-white/40')}>{m.month[0]}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-white/40"><span className="text-brass-300">Gold</span> = comfortable · bars = rainfall</p>
    </Card>
  );
};

const Safety = ({ data, attribution }) => {
  const nearest = data.nearest || {};
  return (
    <Card icon={ShieldCheck} title={`Safety · ${data.place?.name || ''}`} subtitle="Emergency: dial 112" attribution={attribution}>
      <div className="grid grid-cols-2 gap-1.5">
        {(data.emergency_numbers || []).slice(0, 6).map((e) => (
          <a key={e.number} href={`tel:${e.number}`} className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2 transition-colors hover:bg-white/[0.06]">
            <span className="truncate text-[11.5px] text-white/55">{e.service}</span>
            <span className="ml-2 flex items-center gap-1 text-[13px] font-medium text-brass-300"><Phone className="h-3 w-3" />{e.number}</span>
          </a>
        ))}
      </div>
      {['police', 'hospitals', 'pharmacies'].map((k) => nearest[k]?.length ? (
        <div key={k} className="mt-3">
          <div className="text-[11px] uppercase tracking-[0.14em] text-white/35">Nearest {k}</div>
          {nearest[k].slice(0, 2).map((p) => (
            <Row key={p.name}><span className="truncate">{p.name}</span><span className="text-[11px] text-white/40">{p.distance_km} km</span></Row>
          ))}
        </div>
      ) : null)}
      {data.local_notes && <p className="mt-2 line-clamp-4 text-[12px] leading-relaxed text-white/55">{data.local_notes}</p>}
    </Card>
  );
};

const Budget = ({ data }) => (
  <Card icon={Wallet} title={`${inr(data.total_inr)} budget`} subtitle={`${data.travellers} people · ${data.days} days · ${data.style}`}>
    <div className="mb-3 flex h-2 overflow-hidden rounded-full">
      {(data.categories || []).map((c, i) => (
        <div key={c.category} style={{ width: `${c.share * 100}%`, opacity: 1 - i * 0.13 }} className="bg-brass-400" />
      ))}
    </div>
    <div className="divide-y divide-white/[0.05]">
      {(data.categories || []).map((c) => (
        <Row key={c.category}>
          <span className="capitalize">{c.category.replace('_', ' ')}</span>
          <span className="text-[12px] text-white/60">{inr(c.total_inr)} <span className="text-white/35">· {inr(c.per_person_per_day_inr)}/person/day</span></span>
        </Row>
      ))}
    </div>
    <div className="mt-2 rounded-xl bg-brass-400/10 px-3 py-2 text-[12.5px] text-brass-200">Each person: {inr(data.per_person_inr)} · {inr(data.per_person_per_day_inr)} per day</div>
  </Card>
);

const Flights = ({ data, attribution }) => (
  <Card icon={Plane} title={`${data.origin} → ${data.destination}`} subtitle={`${data.date} · ${data.flights?.length || 0} flights`} attribution={attribution}>
    {!data.flights?.length && (data.fare_estimate_inr ? (
      <div className="rounded-xl bg-white/[0.03] px-3 py-3">
        <div className="text-[11px] uppercase tracking-[0.14em] text-white/35">Typical one-way economy</div>
        <div className="mt-1 font-heading font-semibold text-[24px] text-white">~{range(data.fare_estimate_inr)}</div>
        <div className="mt-1 text-[11.5px] text-white/45">Live schedules aren't available right now. Open a booking site below for today's flights and fares.</div>
      </div>
    ) : <Empty>No scheduled flights found for this date.</Empty>)}
    <div className="space-y-1.5">
      {(data.flights || []).slice(0, 6).map((f, i) => (
        <div key={f.id || i} className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2.5">
          <div className="min-w-0">
            <div className="text-[13px] text-white/90">{f.flight_number || f.carrier} {i === 0 && <Tag tone="brass">cheapest</Tag>}</div>
            <div className="text-[11px] text-white/40">{time(f.departure)} → {time(f.arrival)} · {dur(f.duration_minutes)} · {f.stops ? `${f.stops} stop` : 'non-stop'}</div>
          </div>
          <div className="text-right text-[13.5px] text-white">~{inr(f.price_inr)}</div>
        </div>
      ))}
    </div>
    {data.flights?.length > 0 && <p className="mt-2 text-[11px] text-white/35">Fares are estimates; the airline site shows today's price.</p>}
    <BookLinks links={data.book} />
  </Card>
);

const Trains = ({ data, attribution }) => (
  <Card icon={TrainFront} title={`${data.origin} → ${data.destination}`} subtitle={`${data.date} · ${data.trains?.length || 0} trains`} attribution={attribution}>
    {!data.trains?.length && <Empty>{data.live === false ? "Live train data isn't reachable right now. IRCTC lists every train and seat availability for this route." : 'No direct trains found on this date.'}</Empty>}
    {!data.trains?.length && data.unavailable_reason && (
      <p className="mb-1 break-words text-[10.5px] leading-snug text-white/30">Provider said: {data.unavailable_reason}</p>
    )}
    <div className="space-y-1.5">
      {(data.trains || []).slice(0, 6).map((t, i) => (
        <div key={t.id || i} className="rounded-xl bg-white/[0.03] px-3 py-2.5">
          <div className="flex items-center justify-between">
            <div className="truncate text-[13px] text-white/90">{t.train_name} <span className="text-white/40">#{t.train_number}</span></div>
            <div className="shrink-0 text-[12px] text-white/60"><Clock className="mr-1 inline h-3 w-3" />{dur(t.duration_minutes)}</div>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {(t.class_options || []).map((c) => (
              <Tag key={c.class_code} tone={/avail/i.test(c.availability) ? 'teal' : 'muted'}>{c.class_code} · {inr(c.price_inr)}</Tag>
            ))}
          </div>
        </div>
      ))}
    </div>
    <BookLinks links={data.book} />
  </Card>
);

/* the card is a summary; the whole plan opens full screen (ItineraryPlan) */
const Itinerary = ({ data, onOpenItinerary }) => {
  const days = data.days || data.itinerary || [];
  const t = tripOf(data);
  const when = t.start ? `${new Date(`${t.start}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${new Date(`${t.end}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : null;
  return (
    <Card icon={CalendarDays} title={`${t.days || days.length}-day ${t.destination} plan`}
      subtitle={[when, `${t.group} · ${t.travellers}`, t.budget && inr(t.budget)].filter(Boolean).join(' · ')}>
      <ol className="space-y-1.5">
        {days.map((d) => (
          <li key={d.day} className="flex items-baseline gap-2.5 text-[12.5px]">
            <span className="w-11 shrink-0 text-white/40">Day {d.day}</span>
            <span className="min-w-0 flex-1 truncate text-white/85">{d.title}</span>
            {d.estimated_spend_inr != null && <span className="shrink-0 text-[11px] text-white/35">~{inr(d.estimated_spend_inr)}</span>}
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => (onOpenItinerary ? onOpenItinerary(data) : openPlanPage(data))}
          className="inline-flex items-center gap-1.5 rounded-full bg-brass-400 px-3 py-1.5 text-[12px] font-medium text-forest-950 hover:bg-brass-300">
          <Maximize2 className="h-3.5 w-3.5" /> Review itinerary
        </button>
        <button onClick={() => downloadItineraryPdf(data)}
          className="inline-flex items-center gap-1.5 rounded-full border border-brass-400/30 px-3 py-1.5 text-[12px] font-medium text-brass-300 hover:bg-brass-400/10">
          <Download className="h-3.5 w-3.5" /> Download PDF
        </button>
      </div>
      {data.is_template && <p className="mt-2 text-[11px] text-white/35">Basic template — the planner couldn't be reached.</p>}
    </Card>
  );
};

/* phrasebook: tap a line to hear it in the local voice of the browser */
const speak = (text, lang) => {
  if (!('speechSynthesis' in window) || !text) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang || 'hi-IN';
  u.rate = 0.9;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang === u.lang);
  if (voice) u.voice = voice;
  window.speechSynthesis.speak(u);
};

const Phrases = ({ data, attribution }) => (
  <Card icon={Languages} title={`Speak ${data.language}`} subtitle={[data.situation?.replace('_', ' / '), data.script].filter(Boolean).join(' · ')} attribution={attribution}>
    <div className="divide-y divide-white/[0.05]">
      {(data.phrases || []).map((p, i) => (
        <button key={i} onClick={() => speak(p.local, data.tts_lang)} className="flex w-full items-start gap-3 py-2 text-left">
          <Volume2 className="mt-1 h-3.5 w-3.5 shrink-0 text-brass-400" />
          <span className="min-w-0">
            <span className="block text-[11.5px] text-white/45">{p.meaning}</span>
            <span className="block text-[14px] text-white/90">{p.local}</span>
            {p.say_it && <span className="block text-[11.5px] italic text-brass-200/80">{p.say_it}</span>}
          </span>
        </button>
      ))}
    </div>
    <p className="mt-1 text-[11px] text-white/35">Tap a line to hear it.</p>
  </Card>
);

const Booking = ({ data }) => (
  <Card icon={Ticket} title={`Booking ready · ${data.item || data.kind}`} subtitle="Confirm and pay on the official site">
    <div className="grid grid-cols-2 gap-2 text-[12px]">
      {data.origin && <div><div className="text-white/35">From</div><div className="text-white/85">{data.origin}</div></div>}
      <div><div className="text-white/35">{data.kind === 'stay' ? 'Where' : 'To'}</div><div className="text-white/85">{data.destination}</div></div>
      <div><div className="text-white/35">Date</div><div className="text-white/85">{data.date}</div></div>
      <div><div className="text-white/35">Travellers</div><div className="flex items-center gap-1 text-white/85"><Users className="h-3 w-3" />{data.travellers}</div></div>
    </div>
    <BookLinks links={data.links} />
  </Card>
);

export const PanoramaTeaser = ({ data, attribution, onOpen }) => {
  const scene = data.scene;
  if (!scene) return null;
  return (
    <Card icon={Orbit} title={`${scene.kind === '360' ? '360°' : 'Panorama'} · ${scene.name}`}
      subtitle={[scene.city, scene.state, scene.vantages?.length > 1 && `${scene.vantages.length} viewpoints`].filter(Boolean).join(' · ')}
      attribution={attribution}>
      <button onClick={() => onOpen?.(scene)} className="group relative block w-full overflow-hidden rounded-xl">
        <img src={scene.preview_url} alt={scene.name} className="h-40 w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
        <span className="absolute inset-0 bg-gradient-to-t from-forest-950/80 to-transparent" />
        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-brass-400 px-3 py-1.5 text-[12px] font-medium text-forest-950">
          <Maximize2 className="h-3.5 w-3.5" /> Enter 360° view
        </span>
      </button>
      {scene.tour_id && (
        <a href={`/360?tour=${encodeURIComponent(scene.tour_id)}`} className="mt-2.5 inline-flex items-center gap-1 text-[12px] text-brass-300 hover:text-brass-200">
          Watch the full VR tour, moving by itself →
        </a>
      )}
    </Card>
  );
};


const Packing = ({ data }) => (
  <Card icon={Backpack} title={`What to pack · ${data.place}`}
    subtitle={data.month ? `${data.month}: ${Math.round(data.month_low)}° to ${Math.round(data.month_high)}°C` : 'Based on the forecast'}>
    <ul className="space-y-1.5">
      {(data.packing || []).map((p) => (
        <li key={p} className="flex gap-2.5 text-[13px] text-white/80"><span className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-brass-400" />{p}</li>
      ))}
    </ul>
    {data.best_months?.length > 0 && <p className="mt-3 text-[12px] text-white/50">Best months: <span className="text-brass-300">{data.best_months.join(', ')}</span></p>}
  </Card>
);

const Discover = ({ data, attribution }) => (
  <Card icon={Compass} title={`${(data.category || 'places').replace('_', ' ')} · ${data.where}`} subtitle={`${data.places?.length || 0} places`} attribution={attribution}>
    {!data.places?.length && <Empty>Nothing mapped for this yet.</Empty>}
    <div className="grid grid-cols-2 gap-2">
      {(data.places || []).slice(0, 8).map((p) => (
        <a key={p.id} href={p.wiki || undefined} target="_blank" rel="noreferrer" className="group overflow-hidden rounded-xl bg-white/[0.03]">
          <div className="relative h-20 overflow-hidden bg-forest-800">
            {p.image && <img src={p.image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />}
          </div>
          <div className="px-2.5 py-2">
            <div className="truncate text-[12.5px] text-white/90">{p.name}</div>
            <div className="truncate text-[10.5px] text-white/40">{[p.type, p.district || p.state, p.distance_km != null && `${p.distance_km} km`].filter(Boolean).join(' · ')}</div>
          </div>
        </a>
      ))}
    </div>
  </Card>
);

/* radial city graph: start node in the middle, sights placed by real bearing and distance */
const CityGraph = ({ data, attribution }) => {
  const route = data.route || [];
  const maxKm = Math.max(1, ...route.map((r) => r.distance_km || 0));
  const pos = (r) => {
    const rad = ((r.bearing || 0) - 90) * (Math.PI / 180);
    const d = 26 + ((r.distance_km || 0) / maxKm) * 62;
    return [110 + Math.cos(rad) * d, 100 + Math.sin(rad) * d];
  };
  const pts = route.map(pos);
  return (
    <Card icon={Mountain} title={`${data.city?.name} from ${data.start?.name}`}
      subtitle={`${route.length} stops · local transport ~${range(data.day_transport_inr)} per person${data.metro ? ' · metro city' : ''}`}
      attribution={attribution}>
      <svg viewBox="0 0 220 200" className="mx-auto mb-2 h-44 w-full">
        {[30, 60, 90].map((r) => <circle key={r} cx="110" cy="100" r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeDasharray="2 4" />)}
        <polyline points={[[110, 100], ...pts].map((p) => p.join(',')).join(' ')} fill="none" stroke="rgba(215,238,78,0.45)" strokeWidth="1.2" strokeDasharray="3 3" />
        <circle cx="110" cy="100" r="6" fill="#D7EE4E" />
        <text x="110" y="118" textAnchor="middle" fontSize="7" fill="rgba(255,255,255,0.55)">{data.start?.station_code || 'start'}</text>
        {pts.map(([x, y], i) => (
          <g key={route[i].id}>
            <circle cx={x} cy={y} r="4.5" fill="#112117" stroke="#D7EE4E" strokeWidth="1.2" />
            <text x={x} y={y + 2.3} textAnchor="middle" fontSize="5.5" fill="#E6F58A">{i + 1}</text>
          </g>
        ))}
      </svg>
      <ol className="space-y-1.5">
        {route.map((r, i) => (
          <li key={r.id} className="flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-brass-400/40 text-[10px] text-brass-300">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] text-white/90">{r.name}</div>
              <div className="truncate text-[10.5px] text-white/40">{r.type} · {r.distance_km} km from start</div>
            </div>
            <div className="shrink-0 text-right text-[11px] text-white/60">
              <div className="capitalize">{r.leg_mode}</div>
              <div className="text-white/35">{r.leg_cost_inr?.[1] ? `~${range(r.leg_cost_inr)}` : 'free'} · {r.leg_km} km</div>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-white/35"><Station className="h-3 w-3" />{data.note}</p>
    </Card>
  );
};

/* curated tours carry a short story: what it is, what to look for, how to visit */
const VISIT_ROWS = [
  ['best_time', 'Best time'], ['hours', 'Hours'], ['entry', 'Entry'], ['duration', 'Time needed'],
  ['nearest_station', 'Nearest station'], ['nearest_airport', 'Nearest airport'],
];

const Story = ({ data }) => {
  const s = data.story;
  if (!s) return null;
  return (
    <Card icon={BookOpen} title={data.name} subtitle={s.tagline}>
      {s.intro && <p className="text-[12.5px] leading-relaxed text-white/75">{s.intro}</p>}
      {s.see_this?.length > 0 && (
        <div className="mt-3 space-y-2">
          <div className="text-[10.5px] uppercase tracking-[0.18em] text-white/35">Look for</div>
          {s.see_this.slice(0, 4).map((x) => (
            <div key={x.title}>
              <div className="text-[12.5px] text-brass-200">{x.title}</div>
              <div className="text-[11.5px] leading-snug text-white/55">{x.detail}</div>
            </div>
          ))}
        </div>
      )}
      {s.visiting && (
        <div className="mt-3 divide-y divide-white/[0.05] border-t border-white/[0.06]">
          {VISIT_ROWS.filter(([k]) => s.visiting[k]).map(([k, label]) => (
            <div key={k} className="flex gap-3 py-1.5 text-[11.5px]">
              <span className="w-24 shrink-0 text-white/35">{label}</span>
              <span className="text-white/75">{s.visiting[k]}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};

/* live reviews (Google + Tripadvisor) and bookable experiences (Viator) */
const Stars = ({ value }) => (
  <span className="inline-flex items-center gap-0.5 text-brass-300">
    <Star className="h-3 w-3 fill-current" />
    <span className="text-[12px] font-medium">{value != null ? Number(value).toFixed(1) : '—'}</span>
  </span>
);

const Reviews = ({ data, attribution }) => {
  const ta = data.tripadvisor;
  const f = data.open?.facts || {};
  const photo = data.open?.photos?.[0];
  const list = (ta?.reviews || []).map((r) => ({ ...r, src: 'Tripadvisor' })).filter((r) => r.text).slice(0, 4);
  const facts = [
    f.opening_hours && ['Hours', f.opening_hours], f.fee && ['Entry', f.fee],
    f.visitors_per_year && ['Visitors / year', f.visitors_per_year.toLocaleString('en-IN')],
    f.heritage?.length && ['Protected as', f.heritage.join(', ')], f.wheelchair && ['Access', f.wheelchair],
  ].filter(Boolean);
  return (
    <Card icon={Star} title={`Reviews · ${data.name}`}
      subtitle={data.combined ? `${data.combined.rating} from ${data.combined.count.toLocaleString('en-IN')} ratings` : data.open?.wikipedia?.description || ''}
      attribution={attribution}>
      {photo && <img src={photo.src} alt="" loading="lazy" className="mb-3 h-32 w-full rounded-xl object-cover" />}
      {facts.length > 0 && (
        <div className="mb-2 divide-y divide-white/[0.05]">
          {facts.map(([k, v]) => <Row key={k}><span className="text-white/45">{k}</span><span className="text-right">{v}</span></Row>)}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {ta && (
          <a href={ta.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-white/[0.05] px-3 py-1 text-[11.5px] text-white/70">
            Tripadvisor <Stars value={ta.rating} /> <span className="text-white/40">({(ta.count || 0).toLocaleString('en-IN')})</span>
          </a>
        )}
      </div>
      {ta?.ranking && <p className="mt-2 text-[11.5px] text-white/50">{ta.ranking}</p>}
      <div className="mt-2 divide-y divide-white/[0.05]">
        {list.map((r, i) => (
          <div key={i} className="py-2">
            <div className="flex items-center justify-between gap-2 text-[11.5px] text-white/50">
              <span>
                {r.author_url ? <a href={r.author_url} target="_blank" rel="noreferrer" className="hover:underline">{r.author}</a> : r.author}
                {r.when && ` · ${r.when}`} · {r.src}
              </span>
              <Stars value={r.rating} />
            </div>
            <p className="mt-1 line-clamp-3 text-[12.5px] leading-snug text-white/75">{r.text}</p>
          </div>
        ))}
      </div>
      {photo?.credit && <p className="mt-1 text-[10.5px] text-white/30">Photo: {photo.credit}</p>}
    </Card>
  );
};

const Experiences = ({ data, attribution }) => (
  <Card icon={Ticket} title={`Bookable experiences · ${data.city || ''}`} subtitle={`${data.products?.length || 0} picks`} attribution={attribution}>
    <div className="divide-y divide-white/[0.05]">
      {(data.products || []).slice(0, 6).map((p) => (
        <a key={p.code} href={p.url} target="_blank" rel="noreferrer" className="flex gap-3 py-2">
          {p.image && <img src={p.image} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-lg object-cover" />}
          <div className="min-w-0 flex-1">
            <div className="line-clamp-2 text-[13px] text-white/90">{p.title}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-white/45">
              {p.rating != null && <Stars value={p.rating} />}
              {p.reviews > 0 && <span>({p.reviews.toLocaleString('en-IN')})</span>}
              {p.duration && <span>{p.duration}</span>}
              {p.free_cancellation && <Tag tone="teal">Free cancellation</Tag>}
            </div>
          </div>
          {p.price != null && <div className="shrink-0 text-right text-[12.5px] text-brass-200">from<br />{inr(p.price)}</div>}
        </a>
      ))}
    </div>
  </Card>
);

/* explore_place / show_panorama return one bundle; show it as separate cards */
export function expandResult(r) {
  if (!r.data || !['explore_place', 'show_panorama'].includes(r.tool)) return [r];
  const d = r.data;
  const out = [];
  if (d.scene) out.push({ ...r, ui_event: 'SHOW_PANORAMA', data: { place: d.place?.name || d.place, scene: d.scene } });
  if (d.scene?.story) out.push({ ui_event: 'SHOW_STORY', data: { name: d.scene.name, story: d.scene.story } });
  if (r.tool === 'show_panorama') return out.length ? out : [r];
  if (d.weather_now) out.push({ ui_event: 'SHOW_WEATHER', data: { place: d.place, ...d.weather_now, packing: [] }, attribution: [] });
  if (d.packing?.length) {
    const m = d.season?.travel_month;
    out.push({ ui_event: 'SHOW_PACKING', data: { place: d.place?.name, packing: d.packing, best_months: d.season?.best_months,
      month: m?.month, month_low: m?.low_c, month_high: m?.high_c } });
  }
  if (d.guide) out.push({ ui_event: 'SHOW_GUIDE', data: d.guide, attribution: r.attribution?.filter((a) => /Wikivoyage/.test(a)) });
  return out;
}

const RENDERERS = {
  SHOW_WEATHER: Weather,
  SHOW_PLACES: Places,
  SHOW_HOTELS: Stays,
  SHOW_ROUTE: RouteCard,
  SHOW_BUS_ROUTES: BusRoutes,
  SHOW_GUIDE: Guide,
  SHOW_SEASON: Season,
  SHOW_SAFETY: Safety,
  SHOW_BUDGET: Budget,
  SHOW_FLIGHTS: Flights,
  SHOW_TRAINS: Trains,
  SHOW_ITINERARY: Itinerary,
  SHOW_BOOKING: Booking,
  SHOW_PANORAMA: PanoramaTeaser,
  SHOW_PACKING: Packing,
  SHOW_DISCOVER: Discover,
  SHOW_CITY_GRAPH: CityGraph,
  SHOW_STORY: Story,
  SHOW_PHRASES: Phrases,
  SHOW_CAB: Cab,
  SHOW_MAP: MapCard,
  SHOW_CULTURE: Culture,
  SHOW_CHECKLIST: Checklist,
  SHOW_ALERTS: Alerts,
  SHOW_TIMING: Timing,
  SHOW_DOC_LINK: DocLink,
  SHOW_TRAIN_STATUS: TrainStatus,
  SHOW_PNR: Pnr,
  SHOW_SCHEDULE: Schedule,
  SHOW_SEATS: Seats,
  SHOW_FARE: Fare,
  SHOW_STATION_BOARD: StationBoard,
  SHOW_RAIL_LOOKUP: RailLookup,
  SHOW_REVIEWS: Reviews,
  SHOW_EXPERIENCES: Experiences,
  SHOW_GEM: GemCard,
  SHOW_DIARY: DiaryCard,
};

export function ResultCard({ result, onOpenPanorama, onOpenItinerary }) {
  const Comp = RENDERERS[result.ui_event];
  if (!Comp || !result.data) return null;
  return <Comp data={result.data} attribution={result.attribution} onOpen={onOpenPanorama} onOpenItinerary={onOpenItinerary} />;
}
