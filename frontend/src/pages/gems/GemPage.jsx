import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle, CalendarDays, Check, Flag, Hospital, Lightbulb, MapPin, MessageSquare, Mic, Navigation, Phone,
  ShieldCheck, Star, ThumbsUp, Users,
} from 'lucide-react';
import { Breadcrumbs, EmptyState, MonthStrip, PageShell, Section, Tag, useTopOnChange } from '../../components/explore/ui';
import { GemTile, SharedBy, useGemPhotos } from '../../components/gems/GemTile';
import MiniMap from '../../components/results/MiniMap';
import { STANDARD_LABELS, categoryLabel, getGem, levelTone, markHelpful, reportGem } from '../../lib/gems';
import { MONTHS } from '../../data/india';

/* /hidden-gems/:slug — one gem: photos, the traveller's review, things to do, an honest safety panel,
   local insights, how to reach, a map, and a way to ask Safar about it. */

const TONE = { good: 'bg-zest-300/70 text-pine-950', mid: 'bg-meadow-100 text-pine-800', bad: 'bg-clay-100 text-clay-600' };

/* Six-photo catalogue: a large cover plus five tiles; any tile opens a full-screen viewer (arrows, Esc, 1/6 counter). */
function GemGallery({ gem }) {
  const photos = useGemPhotos(gem, 1280, 6);
  const [broken, setBroken] = useState({});
  const [open, setOpen] = useState(-1);
  const list = photos.filter((p) => !broken[p.src]);
  const n = list.length;

  useEffect(() => {
    if (open < 0) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(-1);
      if (e.key === 'ArrowRight') setOpen((i) => (i + 1) % n);
      if (e.key === 'ArrowLeft') setOpen((i) => (i - 1 + n) % n);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, n]);

  if (!n) return <div className="mt-6 h-[300px] animate-pulse rounded-[28px] bg-gradient-to-br from-pine-800 to-pine-950 sm:h-[460px]" />;

  const img = (p, i, cls) => (
    <button key={p.src} type="button" onClick={() => setOpen(i)} className={`group relative overflow-hidden bg-pine-900 ${cls}`}>
      <img src={p.src} alt={`${gem.name} photo ${i + 1}`} loading={i ? 'lazy' : 'eager'} onError={() => setBroken((b) => ({ ...b, [p.src]: true }))}
        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
      <span className="absolute left-3 top-3 rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] text-white backdrop-blur">{i + 1}/{n}</span>
    </button>
  );

  return (
    <>
      <div className="mt-6 grid h-[320px] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-[28px] sm:h-[460px]">
        {img(list[0], 0, n > 1 ? 'col-span-4 row-span-2 md:col-span-2' : 'col-span-4 row-span-2')}
        {list.slice(1, 5).map((p, k) => img(p, k + 1, 'hidden md:block'))}
      </div>
      {n > 1 && (
        <div className="mt-2 flex items-center justify-between text-[12.5px] font-light text-pine-500">
          <span>{list[0].own ? `Photos by ${gem.submitted_by || 'the traveller'}` : 'Photos: Wikimedia Commons, free licences'}</span>
          <button type="button" onClick={() => setOpen(0)} className="rounded-full border border-pine-900/15 bg-white px-3.5 py-1.5 font-medium text-pine-900">View all {n} photos</button>
        </div>
      )}
      {open >= 0 && list[open] && (
        <div className="fixed inset-0 z-[90] flex flex-col bg-black/92 p-4 sm:p-8" onClick={() => setOpen(-1)} role="dialog" aria-modal="true">
          <div className="flex items-center justify-between text-white/80">
            <span className="text-[13px]">{gem.name} · {open + 1}/{n}</span>
            <button type="button" className="rounded-full bg-white/10 px-3 py-1 text-[13px]" onClick={() => setOpen(-1)}>Close (Esc)</button>
          </div>
          <div className="relative flex flex-1 items-center justify-center" onClick={(e) => e.stopPropagation()}>
            <img src={list[open].src} alt={`${gem.name} ${open + 1}`} className="max-h-[78vh] max-w-full rounded-2xl object-contain" />
            {n > 1 && <>
              <button type="button" aria-label="Previous" onClick={() => setOpen((i) => (i - 1 + n) % n)} className="absolute left-0 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-2xl text-white">‹</button>
              <button type="button" aria-label="Next" onClick={() => setOpen((i) => (i + 1) % n)} className="absolute right-0 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-2xl text-white">›</button>
            </>}
          </div>
          {list[open].credit && <p className="text-center text-[11.5px] text-white/55">{list[open].credit}</p>}
          <div className="mt-3 flex justify-center gap-2" onClick={(e) => e.stopPropagation()}>
            {list.map((p, i) => (
              <button key={p.src} type="button" onClick={() => setOpen(i)} className={`h-12 w-16 overflow-hidden rounded-lg ${i === open ? 'ring-2 ring-zest-400' : 'opacity-60'}`}>
                <img src={p.src} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

export default function GemPage() {
  const { slug } = useParams();
  useTopOnChange(slug);
  const [data, setData] = useState(undefined);
  const [helped, setHelped] = useState(false);
  const [reported, setReported] = useState(false);

  useEffect(() => {
    let live = true;
    setData(undefined);
    getGem(slug).then((d) => { if (live) setData(d); });
    return () => { live = false; };
  }, [slug]);

  if (data === undefined) {
    return <PageShell search={false}><div className="mx-auto mt-10 h-[420px] max-w-[1240px] animate-pulse rounded-[28px] bg-pine-900/10 px-5" /></PageShell>;
  }
  if (!data?.gem) {
    return <PageShell search={false}><EmptyState title="We couldn’t find this gem" body="It may have been removed, or the server isn’t running." to="/hidden-gems" cta="All hidden gems" /></PageShell>;
  }
  const g = data.gem;
  const st = g.safety?.standards || {};
  const helpful = (g.helpful_count || 0) + (helped ? 1 : 0);
  const ask = `Tell me about the hidden gem ${g.name} in ${g.state}: is it safe and how do I get there?`;

  return (
    <PageShell search={false}>
      <div className="mx-auto max-w-[1240px] px-5 pt-6 sm:px-8">
        <Breadcrumbs items={[{ label: 'Hidden gems', to: '/hidden-gems' }, { label: g.state }, { label: g.name }]} />

        <div className="mt-5 flex flex-wrap gap-2">
          <Tag tone="zest">Hidden gem</Tag>
          <Tag>{categoryLabel(g.category)}</Tag>
          {g.source === 'community' && <Tag tone="dark">Shared by a traveller</Tag>}
        </div>
        <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h1 className="font-heading text-[40px] font-light leading-[1] tracking-[-0.05em] text-pine-950 md:text-[58px]">{g.name}</h1>
            <p className="mt-3 text-[16px] font-light text-pine-600">{g.tagline}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] font-light text-pine-500">
              <span className="inline-flex items-center gap-1"><MapPin size={13} /> {[g.nearest_town, g.district, g.state].filter(Boolean).join(', ')}</span>
              <SharedBy gem={g} />
              {g.review?.rating && <span className="inline-flex items-center gap-1"><Star size={13} className="fill-zest-400 text-zest-500" /> {g.review.rating}/5</span>}
            </div>
          </div>
          <div className="flex gap-2">
            <Link to={`/chat?q=${encodeURIComponent(ask)}`} className="inline-flex items-center gap-2 rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13.5px] font-medium text-pine-900 hover:border-pine-900/40"><MessageSquare size={15} /> Ask Safar</Link>
            <Link to={`/voice?q=${encodeURIComponent(`${g.name}, ${g.state} ke baare mein batao`)}`} className="inline-flex items-center gap-2 rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13.5px] font-medium text-pine-900 hover:border-pine-900/40"><Mic size={15} /> Voice guide</Link>
          </div>
        </div>

        <GemGallery gem={g} />

        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_380px]">
          <div className="min-w-0 space-y-12">
            <section>
              <h2 className="font-heading text-[26px] font-medium tracking-[-0.04em]">About {g.name}</h2>
              <p className="mt-3 whitespace-pre-line text-[15.5px] font-light leading-[1.8] text-pine-700">{g.description}</p>
              {(g.crowd || g.difficulty || g.distance) && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {g.crowd && <Tag><Users size={12} /> {g.crowd}</Tag>}
                  {g.difficulty && <Tag><span className="capitalize">{g.difficulty} to reach</span></Tag>}
                  {g.distance && <Tag><MapPin size={12} /> {g.distance}</Tag>}
                </div>
              )}
              {(g.why_it_matters || g.best_time) && (
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {g.why_it_matters && (
                    <div className="rounded-[22px] bg-white p-5">
                      <div className="text-[11.5px] font-medium uppercase tracking-[0.16em] text-pine-500">Why it matters</div>
                      <p className="mt-2 text-[14px] font-light leading-[1.6] text-pine-700">{g.why_it_matters}</p>
                    </div>
                  )}
                  {g.best_time && (
                    <div className="rounded-[22px] bg-white p-5">
                      <div className="text-[11.5px] font-medium uppercase tracking-[0.16em] text-pine-500">Best time to visit</div>
                      <p className="mt-2 text-[14px] font-light leading-[1.6] text-pine-700">{g.best_time}</p>
                    </div>
                  )}
                </div>
              )}
            </section>

            {g.review?.text && (
              <section className="rounded-[26px] bg-white p-6 md:p-8">
                <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={18} className={n <= g.review.rating ? 'fill-zest-400 text-zest-500' : 'text-pine-400/40'} />)}</div>
                <blockquote className="mt-4 font-heading text-[21px] font-light leading-[1.45] tracking-[-0.025em] text-pine-900 md:text-[24px]">“{g.review.text}”</blockquote>
                <div className="mt-4 text-[13px] font-light text-pine-500">— {g.submitted_by || 'A traveller'}{g.review.visited ? `, visited in ${g.review.visited}` : ''}</div>
              </section>
            )}

            {g.things_to_do?.length > 0 && (
              <section>
                <h2 className="font-heading text-[26px] font-medium tracking-[-0.04em]">Things to do</h2>
                <ol className="mt-5 grid gap-3 sm:grid-cols-2">
                  {g.things_to_do.map((t, i) => (
                    <li key={t.title} className="flex gap-4 rounded-[22px] border border-pine-900/10 bg-white p-5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-pine-900 text-[12.5px] text-white">{i + 1}</span>
                      <div>
                        <h3 className="font-heading text-[16.5px] font-medium tracking-[-0.025em] text-pine-950">{t.title}</h3>
                        {t.note && <p className="mt-1 text-[13.5px] font-light leading-[1.55] text-pine-600">{t.note}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {g.local_insights?.length > 0 && (
              <section>
                <h2 className="font-heading text-[26px] font-medium tracking-[-0.04em]">Local insights</h2>
                <ul className="mt-5 space-y-3">
                  {g.local_insights.map((s) => (
                    <li key={s} className="flex gap-3 rounded-2xl bg-white p-4 text-[14.5px] font-light leading-relaxed text-pine-700">
                      <Lightbulb size={18} strokeWidth={1.6} className="mt-0.5 shrink-0 text-clay-500" /> {s}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <h2 className="font-heading text-[26px] font-medium tracking-[-0.04em]">Getting there</h2>
              {g.how_to_reach && <p className="mt-3 text-[15px] font-light leading-[1.75] text-pine-700">{g.how_to_reach}</p>}
              <div className="mt-5 overflow-hidden rounded-[24px]">
                <MiniMap pins={[{ lat: g.lat, lon: g.lon, name: g.name, layer: 'sights', info: g.nearest_town || g.state }]} center={{ lat: g.lat, lon: g.lon }} height={320} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={`https://www.openstreetmap.org/?mlat=${g.lat}&mlon=${g.lon}#map=14/${g.lat}/${g.lon}`} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13px] font-medium"><MapPin size={14} /> Open map</a>
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lon}`} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13px] font-medium"><Navigation size={14} /> Directions</a>
                <Link to={`/chat?q=${encodeURIComponent(`Plan a trip to ${g.name}, ${g.state}`)}`} className="btn-zest px-4 py-2 text-[13px] font-medium">Plan a trip here</Link>
              </div>
            </section>

            <div className="flex flex-wrap items-center gap-3 border-t border-pine-900/10 pt-6 text-[13px]">
              <button onClick={() => { if (!helped) { setHelped(true); markHelpful(g.slug); } }} disabled={helped}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 ${helped ? 'bg-zest-300/70 text-pine-950' : 'border border-pine-900/15 bg-white text-pine-800'}`}>
                {helped ? <Check size={14} /> : <ThumbsUp size={14} />} Helpful{helpful ? ` · ${helpful}` : ''}
              </button>
              <button onClick={() => { if (!reported && window.confirm('Report this listing as wrong, unsafe or not a real place?')) { setReported(true); reportGem(g.slug); } }}
                disabled={reported} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-light text-pine-500 hover:text-pine-900">
                <Flag size={14} /> {reported ? 'Reported, thank you' : 'Report'}
              </button>
            </div>
          </div>

          {/* sticky safety + season */}
          <aside className="space-y-5 lg:sticky lg:top-[92px] lg:self-start">
            <div className="rounded-[26px] border border-pine-900/10 bg-white p-6 shadow-card">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2"><ShieldCheck size={18} className="text-pine-700" /><span className="font-heading text-[19px] font-medium tracking-[-0.03em]">Safety</span></div>
                <span className="rounded-full bg-pine-900 px-3 py-1 text-[13px] text-white">{g.safety?.rating ? `${g.safety.rating}/5` : 'Not rated'}</span>
              </div>
              <dl className="mt-5 space-y-2.5">
                {Object.entries(STANDARD_LABELS).map(([k, l]) => st[k] && (
                  <div key={k} className="flex items-center justify-between gap-3">
                    <dt className="text-[13px] font-light text-pine-600">{l.label}</dt>
                    <dd className={`rounded-full px-2.5 py-1 text-[12px] ${TONE[levelTone(k, st[k])]}`}>{l[st[k]]}</dd>
                  </div>
                ))}
                {st.medical_km != null && (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-1 text-[13px] font-light text-pine-600"><Hospital size={13} /> Medical help</dt>
                    <dd className="rounded-full bg-meadow-100 px-2.5 py-1 text-[12px] text-pine-800">~{st.medical_km} km</dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-1 text-[13px] font-light text-pine-600"><Users size={13} /> Families</dt>
                  <dd className="rounded-full bg-meadow-100 px-2.5 py-1 text-[12px] text-pine-800">{st.family === false ? 'Better for adults' : 'Family friendly'}</dd>
                </div>
              </dl>
              {st.permit && <p className="mt-4 rounded-2xl bg-zest-300/40 p-3 text-[13px] leading-relaxed text-pine-900"><b className="font-medium">Permit:</b> {st.permit}</p>}
              {g.safety?.notes && <p className="mt-3 flex gap-2 text-[13px] font-light leading-relaxed text-pine-700"><AlertTriangle size={15} className="mt-0.5 shrink-0 text-clay-500" /> {g.safety.notes}</p>}
              <p className="mt-4 flex items-center gap-2 border-t border-pine-900/10 pt-4 text-[12.5px] font-light text-pine-500">
                <Phone size={13} /> Emergency anywhere in India: <b className="font-medium text-pine-900">112</b>
              </p>
              <p className="mt-2 text-[11.5px] font-light leading-relaxed text-pine-400">
                {g.source === 'community' ? 'First-hand from the traveller who shared it, not verified by Safar.' : 'Written by the Safar team. Conditions change; check locally.'}
              </p>
            </div>
            {g.best_months?.length > 0 && (
              <div className="rounded-[26px] border border-pine-900/10 bg-white p-6">
                <div className="flex items-center gap-2 text-[13.5px] font-medium text-pine-900"><CalendarDays size={16} /> Best months</div>
                <div className="mt-4"><MonthStrip months={g.best_months} /></div>
                <p className="mt-3 text-[12.5px] font-light text-pine-500">{g.best_months.map((m) => MONTHS[m - 1]).join(', ')}</p>
              </div>
            )}
          </aside>
        </div>
      </div>

      {data.nearby?.length > 0 && (
        <Section title="More hidden gems nearby" sub="Within a few hours of here">
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">{data.nearby.map((n) => <GemTile key={n.slug} gem={n} />)}</div>
        </Section>
      )}
    </PageShell>
  );
}
