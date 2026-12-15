import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, MapPin, ShieldCheck, Sparkles, Star, UserRound, Users } from 'lucide-react';
/* eslint-disable react/prop-types */
import { Photo } from '../explore/ui';
import { categoryLabel, photoUrl } from '../../lib/gems';
import { useCommonsGallery, useWikiPhoto } from '../../data/india/wikiPhotos';

/**
 * Up to 6 photos of a gem: the traveller's own uploads when there are any; otherwise the lead photo of the place's
 * Wikipedia article followed by freely licensed Wikimedia Commons photos found by name and state.
 */
export function useGemPhotos(gem, width = 960, count = 6) {
  const own = (gem?.photos || []).map((p) => ({ src: photoUrl(p.url), credit: p.credit || gem.submitted_by, own: true }));
  const needed = own.length >= 3 ? 0 : count;
  const lead = useWikiPhoto(needed && gem ? { name: gem.name, wiki: gem.wiki || gem.name, state: gem.state } : null, width);
  const more = useCommonsGallery(needed && gem ? `${gem.name} ${gem.state}` : null, count, width);
  if (own.length >= 3) return own.slice(0, count);
  const out = [...own];
  [lead, ...more].forEach((p) => { if (p && !out.some((o) => o.src === p.src)) out.push(p); });
  return out.slice(0, count);
}

/* A photo carousel: arrows on hover, dots, swipe-free (keeps cards light). */
export const GemCarousel = ({ gem, width = 720, className = '', rounded = 'rounded-[26px]', eager = false, showCredit = false }) => {
  const photos = useGemPhotos(gem, width);
  const [i, setI] = useState(0);
  const [broken, setBroken] = useState({});
  const list = photos.filter((p) => !broken[p.src]);
  useEffect(() => { if (i >= list.length) setI(0); }, [list.length, i]);
  const go = (e, d) => { e.preventDefault(); e.stopPropagation(); setI((v) => (v + d + list.length) % list.length); };
  const p = list[i];
  return (
    <div className={`group/car relative overflow-hidden bg-pine-800 ${rounded} ${className}`}>
      {p ? (
        <img key={p.src} src={p.src} alt={gem.name} loading={eager ? 'eager' : 'lazy'}
          onError={() => setBroken((b) => ({ ...b, [p.src]: true }))}
          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
      ) : (
        <Photo item={{ name: gem.name, interests: ['nature'], noFetch: true }} className="h-full w-full" />
      )}
      {list.length > 1 && (
        <>
          <button onClick={(e) => go(e, -1)} aria-label="Previous photo"
            className="absolute left-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-pine-900 opacity-0 transition-opacity group-hover/car:opacity-100"><ChevronLeft size={16} /></button>
          <button onClick={(e) => go(e, 1)} aria-label="Next photo"
            className="absolute right-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-pine-900 opacity-0 transition-opacity group-hover/car:opacity-100"><ChevronRight size={16} /></button>
          <div className="absolute bottom-3 right-4 flex gap-1">
            {list.map((ph, k) => <span key={ph.src} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-4 bg-white' : 'w-1.5 bg-white/50'}`} />)}
          </div>
        </>
      )}
      {showCredit && p && (
        <a href={p.page || '#'} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
          className="absolute bottom-2.5 left-3 max-w-[60%] truncate rounded-full bg-black/45 px-2 py-0.5 text-[10px] text-white/85 backdrop-blur">
          Photo: {p.credit}
        </a>
      )}
    </div>
  );
};

/* single photo (used by the hero) */
export const GemPhoto = ({ gem, width = 960, className = '', eager = false }) => (
  <GemCarousel gem={gem} width={width} className={className} rounded="" eager={eager} />
);

export const SharedBy = ({ gem, light = false }) => (
  <span className={`inline-flex items-center gap-1.5 text-[12.5px] font-light ${light ? 'text-white/80' : 'text-pine-500'}`}>
    {gem.source === 'community'
      ? <><UserRound size={13} strokeWidth={1.6} /> Shared by {gem.submitted_by || 'a traveller'}</>
      : <><Sparkles size={13} strokeWidth={1.6} /> {gem.submitted_by === 'Safar team' ? "Safar's pick" : 'Curated'}</>}
  </span>
);

const rating = (g) => g.review?.rating ? (g.rating || g.review.rating) : null;

export const GemTile = ({ gem }) => (
  <Link to={`/hidden-gems/${gem.slug}`} className="group flex h-full flex-col overflow-hidden rounded-[28px] border border-pine-900/10 bg-white transition-shadow hover:shadow-[0_24px_60px_-30px_rgba(11,22,16,0.45)]">
    <div className="relative">
      <GemCarousel gem={gem} width={720} className="aspect-[16/11]" rounded="" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-pine-950/80 via-transparent to-transparent" />
      <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11.5px] font-medium text-pine-900">{categoryLabel(gem.category)}</span>
      {gem.distance_km != null && (
        <span className="absolute right-3 top-3 rounded-full bg-pine-950/70 px-2.5 py-1 text-[11.5px] font-light text-white backdrop-blur">{gem.distance_km} km away</span>
      )}
      <div className="pointer-events-none absolute inset-x-4 bottom-4 pr-16 text-white">
        <div className="flex items-center gap-1 text-[11.5px] font-light uppercase tracking-[0.14em] text-zest-300"><MapPin size={11} strokeWidth={1.8} /> {gem.nearest_town ? `${gem.nearest_town}, ` : ''}{gem.state}</div>
        <h3 className="mt-1 font-heading text-[23px] font-medium leading-[1.05] tracking-[-0.045em]">{gem.name}</h3>
      </div>
    </div>
    <div className="flex flex-1 flex-col p-5">
      <p className="line-clamp-3 text-[14px] font-light leading-[1.6] text-pine-700">{gem.description || gem.tagline}</p>
      <div className="mb-4 mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] font-light text-pine-600">
        {rating(gem) && <span className="inline-flex items-center gap-1"><Star size={13} className="fill-zest-400 text-zest-500" /> {rating(gem)}</span>}
        {gem.crowd && <span className="inline-flex items-center gap-1"><Users size={13} strokeWidth={1.6} /> {gem.crowd}</span>}
        {gem.safety?.rating && <span className="inline-flex items-center gap-1"><ShieldCheck size={13} strokeWidth={1.6} /> Safety {gem.safety.rating}/5</span>}
        {gem.difficulty && <span className="capitalize">{gem.difficulty}</span>}
      </div>
      <div className="mt-auto flex items-center justify-between border-t border-pine-900/10 pt-4">
        <SharedBy gem={gem} />
        <span className="text-[13px] font-medium text-pine-900 group-hover:underline">View details →</span>
      </div>
    </div>
  </Link>
);
