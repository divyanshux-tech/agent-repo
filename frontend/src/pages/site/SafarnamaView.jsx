import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapPin, MessageCircle, Sparkles } from 'lucide-react';
import { EmptyState, PageShell } from '../../components/explore/ui';
import { Preview } from './SafarnamaPage';
import { diaryPhotoUrl, fetchDiary, loadImage } from '../../lib/diary';

/* /safarnama/:id — what friends see when they open the link or scan the QR code: the reel, the story, the photos. */
export default function SafarnamaView() {
  const { id } = useParams();
  const [d, setD] = useState(undefined);
  const [shots, setShots] = useState([]);

  useEffect(() => {
    let live = true;
    fetchDiary(id).then(async (diary) => {
      if (!live) return;
      setD(diary);
      if (!diary) return;
      const loaded = await Promise.all((diary.shots || []).map((s) => loadImage(diaryPhotoUrl(s.url)).then((img) => ({ ...s, img })).catch(() => null)));
      if (live) setShots(loaded.filter(Boolean));
    });
    return () => { live = false; };
  }, [id]);

  if (d === undefined) return <PageShell search={false}><div className="mx-auto mt-10 h-[480px] max-w-[1100px] animate-pulse rounded-[28px] bg-pine-900/10" /></PageShell>;
  if (!d) return <PageShell search={false}><EmptyState title="This Safarnama isn’t here" body="The link may be wrong, or the server isn’t running." to="/safarnama" cta="Make your own" /></PageShell>;

  const places = [...new Set((d.shots || []).map((s) => s.place).filter(Boolean))];
  const url = typeof window !== 'undefined' ? window.location.href : '';
  return (
    <PageShell search={false}>
      <section className="px-3 pt-4 sm:px-4">
        <div className="mx-auto grid max-w-[1400px] gap-8 rounded-[32px] bg-pine-950 p-6 text-white md:rounded-[40px] md:p-10 lg:grid-cols-[1fr_1.1fr]">
          <div className="flex flex-col justify-center">
            <div className="text-[11.5px] font-medium uppercase tracking-[0.22em] text-zest-300">A Safarnama{d.travellers ? ` by ${d.travellers}` : ''}</div>
            <h1 className="mt-4 font-heading text-[40px] font-light leading-[1.02] tracking-[-0.05em] md:text-[60px]">{d.title}</h1>
            {places.length > 0 && <p className="mt-4 flex flex-wrap items-center gap-1.5 text-[13.5px] text-white/65"><MapPin size={14} /> {places.slice(0, 6).join(' → ')}</p>}
            {d.story && <p className="mt-6 whitespace-pre-line font-heading text-[18px] font-light leading-[1.7] text-white/85">{d.story}</p>}
            <div className="mt-8 flex flex-wrap gap-2">
              <a href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`${d.title}: ${url}`)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#1f9d55] px-4 py-2 text-[13px] font-medium"><MessageCircle size={14} /> Share on WhatsApp</a>
              <Link to="/safarnama" className="btn-zest px-4 py-2 text-[13px] font-medium"><Sparkles size={14} /> Make your own Safarnama</Link>
            </div>
          </div>
          <Preview shots={shots} meta={{ title: d.title, travellers: d.travellers }} style={d.style} ratio={d.ratio} track={d.track} dark />
        </div>
      </section>
      <section className="mx-auto mt-12 max-w-[1240px] px-5 sm:px-8">
        <div className="columns-2 gap-3 md:columns-3 lg:columns-4">
          {(d.shots || []).map((s, i) => (
            <figure key={s.url} className="mb-3 break-inside-avoid overflow-hidden rounded-[20px] bg-white">
              <img src={diaryPhotoUrl(s.url)} alt={s.caption || s.place || `Photo ${i + 1}`} loading="lazy" className="w-full" />
              {(s.caption || s.place) && <figcaption className="p-3 text-[13px] font-light text-pine-700">{s.caption}{s.place && <span className="block text-[11.5px] text-pine-500">{s.place}</span>}</figcaption>}
            </figure>
          ))}
        </div>
      </section>
      <div className="h-20" />
    </PageShell>
  );
}
