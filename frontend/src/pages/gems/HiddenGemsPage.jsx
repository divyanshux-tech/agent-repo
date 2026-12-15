import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera, HandHeart, LocateFixed, MessageSquare, Mic, Search, ShieldCheck, Store, Users, X,
} from 'lucide-react';
import { PageShell } from '../../components/explore/ui';
import { Band, CTABand, Eyebrow, H1, H2, Lead, Steps, TryLines, ZestLink } from '../../components/site/blocks';
import { GemPhoto, GemTile } from '../../components/gems/GemTile';
import { CATEGORIES, listGems } from '../../lib/gems';
import { Reveal } from '../../components/fx/Motion';

/* /hidden-gems — places travellers love that guidebooks miss. Anyone can share one (live location, photos,
   review, safety checks, local insights); it appears here, on nearby destination pages and in Safar's chat
   and voice answers, so the money from visitors reaches villages that rarely see any. */

const HOW = [
  { icon: LocateFixed, title: 'Pin it where you stand', body: 'Use your live location or drop a pin, so the next traveller finds the exact spot.' },
  { icon: Camera, title: 'Add 3–4 real photos', body: 'Your own pictures, the way the place really looks. No stock photos.' },
  { icon: ShieldCheck, title: 'Rate safety honestly', body: 'Solo women, after dark, mobile network, nearest medical help, road, permits.' },
  { icon: HandHeart, title: 'Share what locals know', body: 'Where to eat, which homestay, when to go. Safar tells every traveller who asks.' },
];

export default function HiddenGemsPage() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState('');
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    let live = true;
    listGems({ limit: 200 }).then((d) => { if (!live) return; if (d) setData(d.gems); else setFailed(true); });
    return () => { live = false; };
  }, []);

  const gems = data || [];
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return gems.filter((g) => (!state || g.state === state) && (!cat || g.category === cat)
      && (!n || `${g.name} ${g.state} ${g.nearest_town || ''} ${g.tagline || ''}`.toLowerCase().includes(n)));
  }, [gems, state, cat, q]);
  const states = useMemo(() => [...new Set(gems.map((g) => g.state))].sort(), [gems]);
  const cats = useMemo(() => CATEGORIES.filter(([k]) => gems.some((g) => g.category === k)), [gems]);
  const community = gems.filter((g) => g.source === 'community').length;
  const hero = gems[0];

  return (
    <PageShell search={false}>
      {/* hero: the cause, then the two things you can do */}
      <section className="mx-auto max-w-[1240px] px-5 pt-10 sm:px-8 md:pt-16">
        <div className="grid items-end gap-10 lg:grid-cols-[1.1fr_1fr]">
          <Reveal>
            <Eyebrow>Hidden gems · shared by travellers</Eyebrow>
            <H1>The India guidebooks <span className="text-pine-500">haven’t found yet.</span></H1>
            <Lead className="mt-6 max-w-[540px]">
              Been somewhere beautiful that almost nobody visits? Pin it, add your photos and an honest safety check,
              and Safar will recommend it to every traveller who asks. More visitors to small places means more income for
              the homestays, guides and dhabas that keep them alive.
            </Lead>
            <div className="mt-8 flex flex-wrap gap-3">
              <ZestLink to="/hidden-gems/share">Share a hidden gem</ZestLink>
              <button onClick={() => document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex items-center gap-2 rounded-full border border-pine-900/15 bg-white px-5 py-3 text-[14px] font-medium text-pine-900 hover:border-pine-900/40">
                <Search size={15} /> Explore gems
              </button>
            </div>
            <div className="mt-10 flex gap-10">
              <div><div className="font-heading text-[38px] font-light leading-none tracking-[-0.05em]">{gems.length || '—'}</div><div className="mt-1.5 text-[12.5px] font-light text-pine-500">hidden gems</div></div>
              <div><div className="font-heading text-[38px] font-light leading-none tracking-[-0.05em]">{states.length || '—'}</div><div className="mt-1.5 text-[12.5px] font-light text-pine-500">states</div></div>
              <div><div className="font-heading text-[38px] font-light leading-none tracking-[-0.05em]">{community}</div><div className="mt-1.5 text-[12.5px] font-light text-pine-500">from travellers</div></div>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            {hero ? (
              <Link to={`/hidden-gems/${hero.slug}`} className="group relative block overflow-hidden rounded-[32px] border border-white/80 shadow-[0_30px_80px_-40px_rgba(11,22,16,0.5)]">
                <GemPhoto gem={hero} width={1280} eager className="aspect-[4/3.4]" imgClassName="transition-transform duration-1000 group-hover:scale-[1.04]" />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-pine-950/80 via-transparent to-transparent" />
                <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-4 text-white">
                  <div>
                    <div className="text-[12.5px] font-light text-white/75">{hero.state}</div>
                    <div className="font-heading text-[28px] font-medium tracking-[-0.045em]">{hero.name}</div>
                    <div className="mt-1 max-w-[380px] text-[13.5px] font-light text-white/80">{hero.tagline}</div>
                  </div>
                  <span className="frost shrink-0 rounded-full px-3 py-1.5 text-[12px]">Open</span>
                </div>
              </Link>
            ) : (
              <div className="aspect-[4/3.4] animate-pulse rounded-[32px] bg-pine-900/10" />
            )}
          </Reveal>
        </div>
      </section>

      <Band>
        <div className="mb-10 max-w-[640px]">
          <Eyebrow>How sharing works</Eyebrow>
          <H2>Four honest details make a gem useful.</H2>
        </div>
        <Steps items={HOW} />
      </Band>

      {/* browse */}
      <Band id="explore" className="scroll-mt-24">
        <div className="mb-8 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <Eyebrow>Explore</Eyebrow>
            <H2>Underrated places across India</H2>
            <Lead className="mt-3 max-w-[560px]">Each one has things to do, a safety check, how to reach and what locals recommend.</Lead>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row md:w-auto">
            <label className="flex h-11 items-center gap-2 rounded-full border border-pine-900/15 bg-white px-4 sm:w-[240px]">
              <Search size={15} className="text-pine-500" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search gems" aria-label="Search gems"
                className="min-w-0 flex-1 bg-transparent text-[14px] font-light outline-none placeholder:text-pine-400" />
              {q && <button onClick={() => setQ('')} aria-label="Clear"><X size={14} /></button>}
            </label>
            <select value={state} onChange={(e) => setState(e.target.value)} aria-label="State"
              className="h-11 rounded-full border border-pine-900/15 bg-white px-4 text-[14px] font-light text-pine-800 outline-none">
              <option value="">All states</option>
              {states.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
        </div>
        {cats.length > 0 && (
          <div className="scrollbar-hide -mx-5 mb-8 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:px-0">
            {[['', 'All'], ...cats].map(([k, label]) => (
              <button key={k || 'all'} onClick={() => setCat(k)}
                className={`shrink-0 rounded-full px-4 py-2 text-[13.5px] transition-colors ${cat === k ? 'bg-pine-900 text-white' : 'border border-pine-900/15 bg-white font-light text-pine-700 hover:border-pine-900/40'}`}>
                {label}
              </button>
            ))}
          </div>
        )}
        {failed && (
          <div className="rounded-[26px] border border-pine-900/10 bg-white p-8 text-center">
            <p className="text-[15px] font-light text-pine-600">Couldn’t load hidden gems. Is the Safar server running?</p>
          </div>
        )}
        {!data && !failed && (
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-[26px] bg-pine-900/10" />)}
          </div>
        )}
        {data && (
          shown.length ? (
            <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((g) => <GemTile key={g.slug} gem={g} />)}
            </div>
          ) : (
            <div className="rounded-[26px] border border-dashed border-pine-900/20 p-10 text-center">
              <p className="text-[15px] font-light text-pine-600">No gems here yet. Know one?</p>
              <ZestLink to="/hidden-gems/share" className="mt-4">Be the first to share</ZestLink>
            </div>
          )
        )}
      </Band>

      {/* why it matters */}
      <Band>
        <div className="grid gap-6 lg:grid-cols-3">
          {[
            [Store, 'Local income, not crowds', 'Travellers spread out to villages and small towns, so homestays, guides and local food stalls earn, while famous spots get a little breathing room.'],
            [ShieldCheck, 'Safety you can plan around', 'Every gem carries a first-hand safety rating and standard checks. Safar mentions them, and always reminds travellers that 112 works everywhere in India.'],
            [Users, 'Owned by the community', 'Mark a gem “helpful” or report one that is wrong or unsafe. Five reports hide a listing until it is checked.'],
          ].map(([Icon, title, body]) => (
            <div key={title} className="rounded-[26px] bg-white p-7">
              <Icon size={22} strokeWidth={1.5} className="text-pine-700" />
              <h3 className="mt-5 font-heading text-[20px] font-medium tracking-[-0.035em]">{title}</h3>
              <p className="mt-2 text-[14px] font-light leading-[1.65] text-pine-600">{body}</p>
            </div>
          ))}
        </div>
      </Band>

      {/* the agents know them */}
      <Band>
        <div className="grid items-center gap-10 rounded-[36px] bg-pine-950 p-8 text-white md:p-14 lg:grid-cols-2">
          <div>
            <Eyebrow light>In chat and voice</Eyebrow>
            <H2 light>Ask Safar about any gem, in any language.</H2>
            <Lead light className="mt-4">
              Shared gems become part of what Safar knows. Ask in Hindi, Hinglish or English, and it answers with the
              traveller’s review, the safety checks and a local tip, then plans how to get there.
            </Lead>
          </div>
          <div className="space-y-5">
            <div>
              <div className="mb-2 flex items-center gap-2 text-[12.5px] font-light text-white/60"><MessageSquare size={14} /> Type it</div>
              <TryLines light lines={['Karnataka mein koi hidden gem batao', 'Is Dzükou Valley safe for a solo trek?', 'Offbeat beaches in India']} />
            </div>
            <div>
              <div className="mb-2 flex items-center gap-2 text-[12.5px] font-light text-white/60"><Mic size={14} /> Or say it</div>
              <TryLines light mode="voice" lines={['Gandikota ke baare mein batao', 'Hidden gems near Shillong']} />
            </div>
          </div>
        </div>
      </Band>

      <CTABand title="Know a place that deserves more visitors?" sub="It takes about five minutes. Your gem shows up for travellers straight away."
        primary={{ to: '/hidden-gems/share', label: 'Share a hidden gem' }} secondary={{ to: '/things-to-do', label: 'Browse things to do' }} />
    </PageShell>
  );
}
