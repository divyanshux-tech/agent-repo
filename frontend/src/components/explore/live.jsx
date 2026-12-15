import React, { useEffect, useRef, useState } from 'react';
import {
  Star, ExternalLink, BadgeCheck, Flame, Clock, Award, Ticket, Users, Globe, Landmark, Info, CalendarDays,
} from 'lucide-react';
import { liveExperiences, livePlace } from '../../lib/live';
import { Section, Rail, formatINR } from './ui';

/* Live sections for the Things-to-do pages. They load only when scrolled near (IntersectionObserver),
   and render nothing when a source is off or fails, so the static page always stands on its own.
   Sources: Wikipedia / Wikidata / Commons / OpenStreetMap (free, always on), Tripadvisor via RapidAPI,
   Viator. */

const useNearView = (margin = '400px') => {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !ref.current) return undefined;
    if (!('IntersectionObserver' in window)) { setSeen(true); return undefined; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setSeen(true); }, { rootMargin: margin });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen, margin]);
  return [ref, seen];
};

const Stars = ({ value, size = 14 }) => {
  const v = Number(value) || 0;
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${v.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= Math.round(v) ? 'fill-pine-700 text-pine-700' : 'text-pine-900/20'} />
      ))}
    </span>
  );
};

const compact = (n) => (n >= 1e7 ? `${(n / 1e7).toFixed(1)} crore` : n >= 1e5 ? `${(n / 1e5).toFixed(1)} lakh` : n.toLocaleString('en-IN'));

const Fact = ({ icon: Icon, label, children }) => (
  <div className="flex gap-3 rounded-[18px] border border-pine-900/10 bg-white p-4">
    <Icon size={18} className="mt-0.5 shrink-0 text-pine-600" />
    <div className="min-w-0">
      <div className="text-[11.5px] uppercase tracking-[0.14em] text-pine-500">{label}</div>
      <div className="mt-0.5 break-words text-[14px] text-pine-900">{children}</div>
    </div>
  </div>
);

const ReviewCard = ({ r, fallbackUrl }) => (
  <article className="flex h-full flex-col rounded-[22px] border border-pine-900/10 bg-white p-5">
    <div className="flex items-center gap-3">
      <span className="grid h-9 w-9 place-items-center rounded-full bg-meadow-100 text-[13px] font-medium text-pine-700">{(r.author || '?')[0].toUpperCase()}</span>
      <div className="min-w-0">
        <div className="truncate text-[13.5px] font-medium text-pine-900">{r.author}</div>
        <div className="text-[11.5px] text-pine-500">{[r.when, r.trip_type].filter(Boolean).join(' · ')}</div>
      </div>
    </div>
    <div className="mt-3"><Stars value={r.rating} size={13} /></div>
    {r.title && <h4 className="mt-2 text-[14px] font-medium text-pine-900">{r.title}</h4>}
    <p className="mt-1.5 line-clamp-6 text-[13.5px] leading-relaxed text-pine-700">{r.text}</p>
    {(r.url || fallbackUrl) && (
      <a href={r.url || fallbackUrl} target="_blank" rel="noreferrer" className="mt-auto pt-4 text-[11.5px] text-pine-500 hover:text-pine-900 hover:underline">
        Read on Tripadvisor
      </a>
    )}
  </article>
);

/** Facts, photos, rating and reviews for a destination or sight. */
export const LivePlace = ({ name, city, state, wiki, title = 'Good to know & what travellers say', id = 'live' }) => {
  const [ref, seen] = useNearView();
  const [data, setData] = useState(null);
  useEffect(() => {
    let off = false;
    setData(null);
    if (seen && name) livePlace({ name, city, state, wiki }).then((d) => { if (!off) setData(d || false); });
    return () => { off = true; };
  }, [seen, name, city, state, wiki]);

  const ta = data?.tripadvisor;
  const open = data?.open;
  const f = open?.facts || {};
  const photos = (open?.photos || []).slice(0, 8);
  const reviews = (ta?.reviews || []).filter((r) => r.text);
  const hasFacts = ['opening_hours', 'fee', 'visitors_per_year', 'built', 'heritage', 'wheelchair', 'website'].some((k) => f[k] && (!Array.isArray(f[k]) || f[k].length));

  if (data === false || (data && !ta && !hasFacts && !photos.length)) return <div ref={ref} />;
  return (
    <div ref={ref}>
      {data && (
        <Section id={id} title={title} sub={ta?.ranking || (open?.wikipedia?.description ? `${name}: ${open.wikipedia.description}` : undefined)}>
          {ta && (
            <div className="flex flex-wrap items-center gap-4">
              <a href={ta.url} target="_blank" rel="noreferrer"
                className="flex items-center gap-4 rounded-[20px] border border-pine-900/10 bg-white px-5 py-4 hover:border-pine-900/30">
                <div>
                  <div className="text-[12px] font-medium uppercase tracking-[0.14em] text-pine-500">Tripadvisor</div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="font-heading text-[28px] font-light leading-none text-pine-900">{ta.rating != null ? Number(ta.rating).toFixed(1) : '—'}</span>
                    <Stars value={ta.rating} />
                  </div>
                  <div className="mt-1 text-[12.5px] text-pine-500">{(ta.count || 0).toLocaleString('en-IN')} reviews</div>
                </div>
                <ExternalLink size={16} className="text-pine-400" />
              </a>
              {ta.awards?.map((a) => (
                <span key={a} className="inline-flex items-center gap-1.5 rounded-full bg-zest-300/60 px-3 py-1 text-[12px] font-medium text-pine-900"><Award size={13} /> {a}</span>
              ))}
            </div>
          )}

          {hasFacts && (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {f.opening_hours && <Fact icon={Clock} label="Opening hours">{f.opening_hours}</Fact>}
              {f.fee && <Fact icon={Ticket} label="Entry">{f.fee}</Fact>}
              {f.visitors_per_year && <Fact icon={Users} label="Visitors a year">{compact(f.visitors_per_year)}{f.visitors_year ? ` (${f.visitors_year})` : ''}</Fact>}
              {f.built && <Fact icon={CalendarDays} label="Built">{f.built}</Fact>}
              {f.heritage?.length > 0 && <Fact icon={Landmark} label="Protected as">{f.heritage.join(' · ')}</Fact>}
              {f.wheelchair && <Fact icon={Info} label="Access">{f.wheelchair}</Fact>}
              {f.website && (
                <Fact icon={Globe} label="Official site">
                  <a href={f.website} target="_blank" rel="noreferrer" className="hover:underline">{f.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>
                </Fact>
              )}
            </div>
          )}

          {reviews.length > 0 && (
            <div className="mt-6">
              <Rail itemWidth={320}>{reviews.map((r, i) => <ReviewCard key={i} r={r} fallbackUrl={ta.url} />)}</Rail>
            </div>
          )}

          {photos.length > 0 && (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {photos.map((p) => (
                <figure key={p.src} className="overflow-hidden rounded-[18px] bg-meadow-100">
                  <a href={p.page} target="_blank" rel="noreferrer">
                    <img src={p.src} alt={p.caption || name} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  </a>
                  {p.credit && <figcaption className="truncate px-2 py-1 text-[10.5px] text-pine-500" title={p.credit}>{p.credit}</figcaption>}
                </figure>
              ))}
            </div>
          )}

          <p className="mt-4 text-[11.5px] text-pine-500">
            {ta && <>Rating and reviews from Tripadvisor (via RapidAPI). </>}
            Facts from Wikipedia, Wikidata and OpenStreetMap; photos from Wikimedia Commons with their authors&apos; licences.
            Hours and fees change, so check before you go.
          </p>
        </Section>
      )}
    </div>
  );
};

/* old name */
export const LiveReviews = LivePlace;

const ProductCard = ({ p }) => (
  <a href={p.url} target="_blank" rel="noreferrer sponsored" className="group flex h-full flex-col overflow-hidden rounded-[24px] border border-pine-900/10 bg-white">
    <div className="relative aspect-[16/10] overflow-hidden bg-meadow-100">
      {p.image && <img src={p.image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]" />}
      {p.likely_to_sell_out && (
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11.5px] font-medium text-clay-500"><Flame size={12} /> Likely to sell out</span>
      )}
    </div>
    <div className="flex flex-1 flex-col p-4">
      <h3 className="line-clamp-2 font-heading text-[16.5px] font-medium leading-snug tracking-[-0.02em] text-pine-900">{p.title}</h3>
      <div className="mt-1.5 flex items-center gap-2 text-[12.5px] text-pine-500">
        {p.rating != null && <><Stars value={p.rating} size={12} /> <span>{Number(p.rating).toFixed(1)}</span></>}
        {p.reviews > 0 && <span>({p.reviews.toLocaleString('en-IN')})</span>}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 text-[12px] text-pine-500">
        {p.attraction && <span>{p.attraction}</span>}
        {p.duration && <span>{p.duration}</span>}
        {p.free_cancellation && <span className="inline-flex items-center gap-1 text-pine-700"><BadgeCheck size={12} /> Free cancellation</span>}
      </div>
      <div className="mt-auto pt-4">
        {p.price != null && (
          <div className="text-[12px] text-pine-500">from{' '}
            {p.price_before && p.price_before > p.price && <s className="mr-1">{formatINR(Math.round(p.price_before))}</s>}
            <span className="font-heading text-[18px] font-medium text-pine-900">{formatINR(Math.round(p.price))}</span> per adult
          </div>
        )}
      </div>
    </div>
  </a>
);

/** Bookable experiences with live prices (Viator). Booking happens on Viator. */
export const LiveExperiences = ({ city, state, q, title, sub }) => {
  const [ref, seen] = useNearView();
  const [data, setData] = useState(null);
  useEffect(() => {
    let off = false;
    setData(null);
    if (seen && (city || state)) liveExperiences({ city, state, q, limit: 10, sort: 'RATING' }).then((d) => { if (!off) setData(d || false); });
    return () => { off = true; };
  }, [seen, city, state, q]);

  const products = data?.products || [];
  const source = data?.source || 'Tripadvisor';
  return (
    <div ref={ref}>
      {products.length > 0 && (
        <Section title={title || `Book tours & experiences${city ? ` in ${city}` : ''}`}
          sub={sub || `Live prices from ${source}. You book on ${source}'s page.`}>
          <Rail itemWidth={290}>{products.map((p) => <ProductCard key={p.code} p={p} />)}</Rail>
          <p className="mt-3 text-[11.5px] text-pine-500">Prices per adult as listed by {source}; check the final price on their page before paying.</p>
        </Section>
      )}
    </div>
  );
};
