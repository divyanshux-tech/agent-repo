import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowDown, ArrowLeft, ArrowRight, Check, Clock, Copy, Download, Film, Hash, Image as ImageIcon, Loader2, MapPin, MessageCircle, MessageSquare,
  Mic, Music, Pause, Play, RotateCcw, Route, Share2, Sparkles, Trash2, Upload, Wand2, X,
} from 'lucide-react';
import { PageShell } from '../../components/explore/ui';
import { TryLines } from '../../components/site/blocks';
import MiniMap from '../../components/results/MiniMap';
import { compressImage } from '../../lib/gems';
import {
  RATIOS, STYLES, TRACKS, compose, diaryPhotoUrl, drawFrame, km, loadImage, loadSettings, myDiaries, placeName, playTrack, publish,
  ratioOf, readExif, recordReel, reelLength, saveSettings, shelf, shotSeconds, trackOf,
} from '../../lib/diary';

/* /safarnama — the trip is over, the story isn't. Photos in; Safar reads where and when each was taken, names and
   orders them, writes captions and a travelogue, and cuts a reel with original music, all on this device. Publish to
   get a link + QR code. Agentic bits: EXIF → place names (OpenStreetMap), chronological order, LLM captions/story,
   route map and distance, and the travel_diary tool in chat/voice which opens this page with the stops filled in. */

const MAX = 24;
const MIN_PUBLISH = 4;
const HERO = 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/94/The_Golden_Temple_of_Amrithsar_7.jpg/1280px-The_Golden_Temple_of_Amrithsar_7.jpg';
const uid = () => Math.random().toString(36).slice(2, 10);

export default function SafarnamaPage() {
  const [params] = useSearchParams();
  const stops = useMemo(() => params.getAll('stop').map((s) => s.slice(0, 80)).filter(Boolean), [params]);
  const saved = useMemo(loadSettings, []);
  const [title, setTitle] = useState(saved.title || params.get('title') || '');
  const [travellers, setTravellers] = useState(saved.travellers || '');
  const [language, setLanguage] = useState(saved.language || 'en');
  const [style, setStyle] = useState(saved.style || 'reel');
  const [ratio, setRatio] = useState(saved.ratio || '9:16');
  const [track, setTrack] = useState(saved.track || 'raga');
  const [story, setStory] = useState(saved.story || '');
  const [tagline, setTagline] = useState(saved.tagline || '');
  const [hashtags, setHashtags] = useState(saved.hashtags || []);
  const [shots, setShots] = useState([]);
  const [images, setImages] = useState({});
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [own, setOwn] = useState(null); // {url, name, start}
  const [shared, setShared] = useState(null); // {url, qr}
  const [mine, setMine] = useState([]);
  const fileRef = useRef(null);
  const editorRef = useRef(null);

  /* restore photos kept on this device */
  useEffect(() => {
    shelf.all().then((rows) => {
      const list = (rows || []).sort((a, b) => a.order - b.order).map((r) => ({ ...r, url: URL.createObjectURL(r.blob) }));
      setShots(list);
    });
    myDiaries().then(setMine);
  }, []);
  useEffect(() => { saveSettings({ title, travellers, language, style, ratio, track, story, tagline, hashtags }); }, [title, travellers, language, style, ratio, track, story, tagline, hashtags]);
  useEffect(() => {
    shots.forEach((s) => { if (!images[s.id]) loadImage(s.url).then((img) => setImages((m) => ({ ...m, [s.id]: img }))).catch(() => {}); });
  }, [shots]); // eslint-disable-line react-hooks/exhaustive-deps

  const persist = useCallback((list) => { list.forEach((s, i) => shelf.put({ id: s.id, blob: s.blob, caption: s.caption, place: s.place, lat: s.lat, lon: s.lon, taken: s.taken, order: i })); }, []);
  const update = (list) => { setShots(list); persist(list); };

  /* adding photos: read EXIF from the original, compress, then name places from GPS in the background */
  const add = async (files) => {
    const room = MAX - shots.length;
    const picked = [...files].filter((f) => f.type.startsWith('image/')).slice(0, room);
    if (!picked.length) { setNote(room ? 'Choose JPEG, PNG or WebP photos.' : `A Safarnama holds up to ${MAX} photos.`); return; }
    setBusy('Reading your photos…');
    const added = [];
    for (const f of picked) {
      const exif = await readExif(f);
      const blob = await compressImage(f).catch(() => f);
      const i = shots.length + added.length;
      added.push({ id: uid(), blob, url: URL.createObjectURL(blob), caption: '', place: exif.lat ? '' : (stops[i] || ''), ...exif });
    }
    const list = [...shots, ...added];
    update(list);
    setBusy('');
    const geo = added.filter((s) => s.lat);
    setNote(geo.length ? `Found GPS in ${geo.length} of ${added.length} photo${added.length > 1 ? 's' : ''}. Naming the places…` : 'No GPS in these photos. Add a place name under each one, or let Safar caption them from your title.');
    for (const s of geo) {
      const name = await placeName(s.lat, s.lon);
      if (name) setShots((cur) => { const next = cur.map((x) => (x.id === s.id && !x.place ? { ...x, place: name } : x)); persist(next); return next; });
    }
    if (geo.length) setNote(`Named ${geo.length} place${geo.length > 1 ? 's' : ''} from your photos’ GPS.`);
  };

  const remove = (id) => { shelf.remove(id); const list = shots.filter((s) => s.id !== id); update(list); };
  const clearAll = () => { if (window.confirm('Remove all photos from this Safarnama?')) { shelf.clear(); setShots([]); setImages({}); setShared(null); } };
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= shots.length) return; const list = [...shots]; [list[i], list[j]] = [list[j], list[i]]; update(list); };
  const edit = (id, k, v) => update(shots.map((s) => (s.id === id ? { ...s, [k]: v } : s)));
  const sortByTime = () => update([...shots].sort((a, b) => (a.taken || '9').localeCompare(b.taken || '9')));

  /* agentic: Safar writes it */
  const write = async () => {
    const places = shots.length ? shots.map((s, i) => s.place || s.caption || stops[i] || title || `Photo ${i + 1}`) : stops;
    if (!places.length) { setNote('Add photos (or tell Safar your stops in chat) first.'); return; }
    setBusy('Safar is writing your Safarnama…');
    try {
      const out = await compose({ places, title, travellers, language });
      if (!title || out.ai) setTitle(out.title);
      setTagline(out.tagline || ''); setStory(out.story || ''); setHashtags(out.hashtags || []);
      if (shots.length) update(shots.map((s, i) => ({ ...s, caption: out.captions?.[i] || s.caption })));
      setNote(out.ai ? 'Safar wrote the title, captions and story. Edit anything you like.' : 'Safar’s writer is offline, so these use your own place names. Edit freely.');
    } catch (e) { setNote(e.message); }
    setBusy('');
  };

  /* stats + route */
  const geo = shots.filter((s) => s.lat);
  const distance = geo.slice(1).reduce((sum, s, i) => sum + km(geo[i], s), 0);
  const dates = shots.map((s) => s.taken).filter(Boolean).sort();
  const days = dates.length ? Math.max(1, Math.round((new Date(dates[dates.length - 1]) - new Date(dates[0])) / 86400000) + 1) : null;
  const places = [...new Set(shots.map((s) => (s.place || '').split(',').pop().trim()).filter(Boolean))];
  const per = shotSeconds(style, track);
  const length = shots.length ? reelLength(shots.length, per) : 0;
  const reelShots = shots.filter((s) => images[s.id]).map((s) => ({ ...s, img: images[s.id] }));
  const meta = { title, travellers, tagline };

  /* download + publish */
  const download = async () => {
    if (reelShots.length < 2) { setNote('Add at least two photos to make a reel.'); return; }
    setBusy('Recording 0%');
    try {
      const { blob, ext } = await recordReel({ shots: reelShots, meta, style, ratio, track, ownAudio: own, onProgress: (p) => setBusy(`Recording your reel ${Math.round(p * 100)}%`) });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${(title || 'safarnama').replace(/[^\w-]+/g, '-').toLowerCase()}-${ratio.replace(':', 'x')}.${ext}`;
      a.click();
      setNote(ext === 'webm' ? 'Saved as WebM. Instagram and WhatsApp accept it on Android; on iPhone, Chrome/Edge on a computer can convert, or use the share link.' : 'Saved as MP4.');
    } catch (e) { setNote(e.message); }
    setBusy('');
  };
  const share = async () => {
    if (shots.length < MIN_PUBLISH) { setNote(`Publishing needs at least ${MIN_PUBLISH} photos.`); return; }
    if (!title.trim() || title.trim().length < 3) { setNote('Give your trip a title first (or let Safar write one).'); return; }
    setBusy('Publishing your Safarnama…');
    try {
      const d = await publish({
        title: title.trim(), travellers, story, style, ratio, track: own ? 'raga' : track,
        shots: shots.map((s) => ({ caption: s.caption || '', place: s.place || '' })),
      }, shots.map((s) => s.blob));
      const url = `${window.location.origin}/safarnama/${d.id}`;
      const qr = await QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#0b1610', light: '#ffffff' } });
      setShared({ url, qr, id: d.id });
      setMine((m) => [d, ...m]);
      setNote('Published. Anyone with the link or QR code can watch it.');
    } catch (e) { setNote(e.message); }
    setBusy('');
  };

  return (
    <PageShell search={false}>
      {/* ── hero ── */}
      <section className="px-3 pt-4 sm:px-4">
        <div className="relative mx-auto max-w-[1400px] overflow-hidden rounded-[32px] bg-pine-950 text-white md:rounded-[40px]">
          <img src={shots[0]?.url || HERO} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" />
          <div className="absolute inset-0 bg-gradient-to-b from-pine-950/40 via-pine-950/50 to-pine-950" />
          <div className="relative px-6 pb-14 pt-20 text-center sm:px-10 md:pb-20 md:pt-28">
            <div className="mb-5 inline-flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.22em] text-zest-300"><span className="h-1.5 w-1.5 rounded-full bg-zest-400" /> Safarnama · your digital travel diary</div>
            <h1 className="mx-auto max-w-[900px] font-heading text-[44px] font-light leading-[1] tracking-[-0.05em] md:text-[76px]">
              The trip is over. <span className="text-zest-300">The story isn’t.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-[640px] text-[16.5px] font-light leading-[1.65] text-white/75">
              Drop in the photos you came home with. Safar reads where and when each one was taken, puts them in order, writes the captions and a short travelogue, and cuts a reel to original music. Then download it, or share a link and QR code with everyone who was there.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button onClick={() => fileRef.current?.click()} className="btn-zest px-6 py-3 text-[14.5px] font-medium"><Upload size={16} /> {shots.length ? `Add to your ${shots.length} photos` : 'Add your photos'}</button>
              <button onClick={() => editorRef.current?.scrollIntoView({ behavior: 'smooth' })} className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3 text-[14.5px] font-medium hover:bg-white/10"><Film size={16} /> Make the reel</button>
            </div>
            {stops.length > 0 && (
              <div className="mx-auto mt-8 max-w-[720px] rounded-[22px] bg-white/[0.07] p-4 text-[13px] text-white/80">
                <Sparkles size={14} className="mr-1 inline text-zest-300" /> From your chat with Safar: {stops.join(' → ')}. Add photos in that order and they’ll be labelled automatically.
              </div>
            )}
          </div>
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      </section>

      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        {/* ── trip details ── */}
        <section className="mt-12 grid gap-4 md:grid-cols-[1.4fr_1fr_auto]">
          <Field label="Trip title"><input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 70))} placeholder="Royal echoes of Rajasthan" className="w-full bg-transparent text-[17px] focus:outline-none" /></Field>
          <Field label="Traveller / group"><input value={travellers} onChange={(e) => setTravellers(e.target.value.slice(0, 60))} placeholder="Aarav & Meera" className="w-full bg-transparent text-[17px] focus:outline-none" /></Field>
          <Field label="Captions in">
            <div className="flex gap-1">{[['en', 'English'], ['hinglish', 'Hinglish']].map(([k, l]) => <button key={k} onClick={() => setLanguage(k)} className={`rounded-full px-3 py-1 text-[13px] ${language === k ? 'bg-pine-900 text-white' : 'text-pine-600'}`}>{l}</button>)}</div>
          </Field>
        </section>

        {/* ── photos ── */}
        <section className="mt-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.2em] text-pine-500"><span className="h-1.5 w-1.5 rounded-full bg-zest-500" /> Your photographs <span className="text-pine-400">{shots.length}/{MAX}</span></div>
              <h2 className="mt-2 font-heading text-[30px] font-light tracking-[-0.045em] text-pine-950 md:text-[40px]">Everything you came home with.</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {dates.length > 1 && <button onClick={sortByTime} className="inline-flex items-center gap-1.5 rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13px]"><Clock size={14} /> Order by time taken</button>}
              {shots.length > 0 && <button onClick={clearAll} className="inline-flex items-center gap-1.5 rounded-full border border-clay-500/30 px-4 py-2 text-[13px] text-clay-600"><Trash2 size={14} /> Remove all</button>}
              <button onClick={() => fileRef.current?.click()} className="btn-zest px-4 py-2 text-[13px] font-medium"><Upload size={14} /> Upload photos</button>
            </div>
          </div>
          {(note || busy) && <p className="mt-4 flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-[13.5px] text-pine-700">{busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} className="text-zest-600" />}{busy || note}</p>}

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}>
            {shots.map((s, i) => (
              <div key={s.id} className="group overflow-hidden rounded-[22px] border border-pine-900/10 bg-white">
                <div className="relative aspect-[4/3] bg-pine-900">
                  <img src={s.url} alt={s.place || `Photo ${i + 1}`} className="h-full w-full object-cover" />
                  <span className="absolute left-2 top-2 rounded-full bg-zest-400 px-2 py-0.5 text-[11px] font-semibold text-pine-950">#{i + 1}</span>
                  <button onClick={() => remove(s.id)} aria-label="Remove photo" className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/55 text-white"><X size={14} /></button>
                  <div className="absolute bottom-2 right-2 hidden gap-1 group-hover:flex">
                    <button onClick={() => move(i, -1)} aria-label="Move earlier" className="grid h-7 w-7 place-items-center rounded-full bg-white/90 text-pine-900"><ArrowLeft size={13} /></button>
                    <button onClick={() => move(i, 1)} aria-label="Move later" className="grid h-7 w-7 place-items-center rounded-full bg-white/90 text-pine-900"><ArrowRight size={13} /></button>
                  </div>
                  {s.lat && <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] text-white"><MapPin size={10} className="inline" /> GPS</span>}
                </div>
                <div className="space-y-1 p-2.5">
                  <input value={s.place || ''} onChange={(e) => edit(s.id, 'place', e.target.value.slice(0, 80))} placeholder="Place" className="w-full truncate text-[12.5px] font-medium text-pine-900 placeholder:text-pine-400 focus:outline-none" />
                  <input value={s.caption || ''} onChange={(e) => edit(s.id, 'caption', e.target.value.slice(0, 90))} placeholder="Caption" className="w-full truncate text-[12px] font-light text-pine-600 placeholder:text-pine-400 focus:outline-none" />
                </div>
              </div>
            ))}
            {shots.length < MAX && (
              <button onClick={() => fileRef.current?.click()} className="grid aspect-[4/3] place-items-center rounded-[22px] border-2 border-dashed border-pine-900/20 text-pine-500 hover:border-pine-900/40 hover:text-pine-900">
                <span className="text-center text-[13px]"><Upload size={20} className="mx-auto mb-1" /> Add photo<span className="block text-[11px] text-pine-400">or drop files here</span></span>
              </button>
            )}
          </div>
        </section>

        {/* ── Safar writes + journey ── */}
        <section className="mt-12 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
          <div className="rounded-[28px] bg-pine-950 p-6 text-white md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-white/60"><Wand2 size={14} className="text-zest-300" /> Safar writes it</div>
              <button onClick={write} disabled={!!busy} className="btn-zest px-4 py-2 text-[13px] font-medium"><Sparkles size={14} /> {story ? 'Rewrite' : 'Write captions & story'}</button>
            </div>
            {story ? (
              <>
                {tagline && <p className="mt-5 text-[13px] uppercase tracking-[0.14em] text-zest-300">{tagline}</p>}
                <textarea value={story} onChange={(e) => setStory(e.target.value.slice(0, 2400))} rows={7}
                  className="mt-3 w-full resize-none rounded-2xl bg-white/[0.05] p-4 font-heading text-[17px] font-light leading-[1.65] text-white/90 focus:outline-none" aria-label="Travelogue" />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {hashtags.map((h) => <span key={h} className="rounded-full bg-white/10 px-3 py-1 text-[12px]"><Hash size={11} className="inline" />{h}</span>)}
                  <CopyButton text={`${title}\n\n${story}\n\n${hashtags.map((h) => `#${h}`).join(' ')}`} label="Copy post" />
                </div>
              </>
            ) : (
              <p className="mt-5 text-[15px] font-light leading-relaxed text-white/70">
                Safar turns your place names (read from each photo’s GPS, or typed by you) into a title, a caption per photo, a 100-word travelogue and hashtags, in English or Hinglish. You can edit every word.
              </p>
            )}
          </div>
          <div className="rounded-[28px] border border-pine-900/10 bg-white p-6">
            <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-pine-500"><Route size={14} /> Your journey</div>
            <div className="mt-4 grid grid-cols-4 gap-2 text-center">
              {[[shots.length, 'photos'], [places.length || '—', 'places'], [geo.length > 1 ? `${Math.round(distance)}` : '—', 'km'], [days || '—', days === 1 ? 'day' : 'days']].map(([v, l]) => (
                <div key={l} className="rounded-2xl bg-meadow-50 py-3"><div className="font-heading text-[24px] font-light text-pine-950">{v}</div><div className="text-[11px] uppercase tracking-[0.12em] text-pine-500">{l}</div></div>
              ))}
            </div>
            {geo.length > 0 ? (
              <div className="mt-4 overflow-hidden rounded-[20px]">
                <MiniMap pins={geo.map((s, i) => ({ lat: s.lat, lon: s.lon, name: `#${shots.indexOf(s) + 1} ${s.place || ''}`, layer: 'sights', info: s.caption || '' }))} center={{ lat: geo[0].lat, lon: geo[0].lon }} height={230} />
              </div>
            ) : <p className="mt-4 text-[13px] font-light text-pine-500">Photos straight from your phone’s camera usually carry GPS; Safar maps them here. (WhatsApp-forwarded photos lose it.)</p>}
          </div>
        </section>

        {/* ── reel ── */}
        <section ref={editorRef} className="mt-16 scroll-mt-24">
          <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.2em] text-pine-500"><span className="h-1.5 w-1.5 rounded-full bg-zest-500" /> Cinematic reel</div>
          <h2 className="mt-2 font-heading text-[30px] font-light tracking-[-0.045em] text-pine-950 md:text-[40px]">Your trip, cut to music.</h2>
          <p className="mt-2 text-[15px] font-light text-pine-600">Choose a look and a size, pick a soundtrack, then download the video or send the link.</p>

          <div className="mt-6 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
            <Preview shots={reelShots} meta={meta} style={style} ratio={ratio} track={track} own={own} />
            <div className="space-y-5">
              <Panel title="Look" value={STYLES.find((s) => s.key === style)?.name}>
                <div className="grid grid-cols-2 gap-2">
                  {STYLES.map((s) => (
                    <button key={s.key} onClick={() => setStyle(s.key)} className={`rounded-[18px] border p-3.5 text-left ${style === s.key ? 'border-pine-900 bg-pine-900 text-white' : 'border-pine-900/10 bg-white hover:border-pine-900/30'}`}>
                      <div className="flex items-center justify-between text-[14px] font-medium">{s.name}{style === s.key && <Check size={14} />}</div>
                      <div className={`mt-1 text-[12px] font-light leading-snug ${style === s.key ? 'text-white/70' : 'text-pine-500'}`}>{s.blurb}</div>
                    </button>
                  ))}
                </div>
              </Panel>
              <Panel title="Size" value={`${ratio} · ${ratioOf(ratio).label}`}>
                <div className="grid grid-cols-5 gap-2">
                  {RATIOS.map((r) => (
                    <button key={r.key} onClick={() => setRatio(r.key)} className={`relative rounded-[14px] border px-1 py-3 text-center ${ratio === r.key ? 'border-pine-900 bg-pine-900 text-white' : 'border-pine-900/10 bg-white'}`}>
                      {r.top && <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-zest-400 px-1.5 text-[9px] font-semibold text-pine-950">TOP</span>}
                      <div className="text-[13.5px] font-medium">{r.key}</div><div className={`text-[10px] leading-tight ${ratio === r.key ? 'text-white/65' : 'text-pine-500'}`}>{r.label}</div>
                    </button>
                  ))}
                </div>
              </Panel>
              <Panel title="Soundtrack" value={own ? own.name : trackOf(track).name}>
                <ul className="space-y-1.5">
                  {TRACKS.map((t) => (
                    <li key={t.key}>
                      <button onClick={() => { setTrack(t.key); setOwn(null); }} className={`flex w-full items-center gap-3 rounded-[16px] border px-3.5 py-2.5 text-left ${!own && track === t.key ? 'border-pine-900 bg-meadow-50' : 'border-pine-900/10 bg-white'}`}>
                        <span className="grid h-8 w-8 place-items-center rounded-full bg-pine-900 text-white"><Music size={14} /></span>
                        <span className="min-w-0 flex-1"><b className="block text-[13.5px] font-medium">{t.name}</b><span className="block truncate text-[12px] font-light text-pine-500">{t.mood}{t.key !== 'none' ? ` · ${t.bpm} bpm` : ''}</span></span>
                        {!own && track === t.key && <Check size={15} />}
                      </button>
                    </li>
                  ))}
                </ul>
                <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-[16px] border border-dashed border-pine-900/25 py-2.5 text-[13px] text-pine-700">
                  <Upload size={14} /> {own ? 'Change your own track' : 'Use your own MP3 / WAV'}
                  <input type="file" accept="audio/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setOwn({ url: URL.createObjectURL(f), name: f.name.slice(0, 40), start: 0 }); e.target.value = ''; }} />
                </label>
                {own && (
                  <div className="mt-2 flex items-center gap-2 text-[12.5px] text-pine-600">Start at
                    <input type="range" min={0} max={180} value={own.start} onChange={(e) => setOwn({ ...own, start: +e.target.value })} className="flex-1 accent-pine-900" aria-label="Start time" />
                    <span className="w-10 text-right">{Math.floor(own.start / 60)}:{String(own.start % 60).padStart(2, '0')}</span>
                  </div>
                )}
                <p className="mt-2 text-[11.5px] font-light text-pine-400">Safar’s tracks are generated on your device, so they’re yours to post. Use only music you have the rights to.</p>
              </Panel>
            </div>
          </div>

          {/* action bar */}
          <div className="mt-6 flex flex-col gap-4 rounded-[28px] bg-white p-4 md:flex-row md:items-center md:justify-between md:p-5">
            <div className="flex flex-wrap gap-2">
              {[['Photos', `${shots.length} shots`], ['Length', `${Math.round(length)}s`], ['Look', STYLES.find((s) => s.key === style)?.name], ['Size', ratio]].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-meadow-50 px-4 py-2"><div className="text-[10.5px] uppercase tracking-[0.12em] text-pine-500">{k}</div><div className="text-[14px] font-medium text-pine-900">{v}</div></div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={share} disabled={!!busy} className="btn-zest px-5 py-3 text-[14px] font-medium"><Share2 size={16} /> Share with a link & QR code</button>
              <button onClick={download} disabled={!!busy} className="inline-flex items-center gap-2 rounded-full border border-pine-900/15 px-5 py-3 text-[14px] font-medium text-pine-900"><Download size={16} /> Download {ratio} video</button>
            </div>
          </div>
          {shared && <ShareCard shared={shared} title={title} />}
        </section>

        {/* ── my diaries ── */}
        {mine.length > 0 && (
          <section className="mt-16">
            <h2 className="font-heading text-[26px] font-light tracking-[-0.04em] text-pine-950">Your published Safarnamas</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {mine.map((d) => (
                <Link key={d.id} to={`/safarnama/${d.id}`} className="group overflow-hidden rounded-[22px] border border-pine-900/10 bg-white">
                  <div className="aspect-[4/3] overflow-hidden bg-pine-900">{d.shots?.[0]?.url && <img src={diaryPhotoUrl(d.shots[0].url)} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-105" />}</div>
                  <div className="p-4"><div className="font-heading text-[16px] text-pine-950">{d.title}</div><div className="text-[12px] text-pine-500">{d.shots?.length || 0} photos · {new Date(d.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</div></div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* ── agents ── */}
        <section className="mt-16 grid gap-8 rounded-[32px] bg-white p-7 md:grid-cols-[1fr_1.2fr] md:p-10">
          <div>
            <div className="text-[11.5px] font-medium uppercase tracking-[0.2em] text-pine-500">Works with the chat and voice guide</div>
            <h2 className="mt-3 font-heading text-[30px] font-light leading-[1.05] tracking-[-0.045em] text-pine-950">Tell Safar where you went.</h2>
            <p className="mt-4 text-[15px] font-light leading-[1.7] text-pine-600">Say “mera Rajasthan trip ka reel banao: Amer, Hawa Mahal, Jaisalmer” and Safar writes the title and story, then opens this page with your stops in order, ready for the photos.</p>
          </div>
          <div className="space-y-5">
            <div><div className="mb-2 flex items-center gap-1.5 text-[12px] uppercase tracking-[0.16em] text-pine-500"><MessageSquare size={13} /> Chat</div>
              <TryLines lines={['Write captions for my trip: Munnar, Alleppey houseboat, Fort Kochi', 'Make a travel diary of our Ladakh road trip']} /></div>
            <div><div className="mb-2 flex items-center gap-1.5 text-[12px] uppercase tracking-[0.16em] text-pine-500"><Mic size={13} /> Voice</div>
              <TryLines mode="voice" lines={['Mera Goa trip ka reel banao', 'Hampi aur Badami ki safarnama likho']} /></div>
          </div>
        </section>
        <p className="mt-6 text-center text-[12px] font-light text-pine-400">Photos stay on this device until you publish. Publishing uploads them so the link works; place names come from OpenStreetMap.</p>
        <div className="h-20" />
      </div>
    </PageShell>
  );
}

const Field = ({ label, children }) => (
  <label className="block rounded-[22px] border border-pine-900/10 bg-white px-5 py-3">
    <span className="block text-[10.5px] font-medium uppercase tracking-[0.2em] text-pine-500">{label}</span>
    <span className="mt-1 block">{children}</span>
  </label>
);

const Panel = ({ title, value, children }) => (
  <div className="rounded-[26px] border border-pine-900/10 bg-white p-5">
    <div className="mb-3 flex items-baseline justify-between gap-2"><h3 className="font-heading text-[19px] font-light tracking-[-0.03em] text-pine-950">{title}</h3><span className="truncate text-[12.5px] text-pine-500">{value}</span></div>
    {children}
  </div>
);

function CopyButton({ text, label = 'Copy' }) {
  const [ok, setOk] = useState(false);
  return (
    <button onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); } catch { /* denied */ } }}
      className="inline-flex items-center gap-1.5 rounded-full bg-zest-300 px-3 py-1 text-[12px] font-medium text-pine-950">{ok ? <Check size={12} /> : <Copy size={12} />} {ok ? 'Copied' : label}</button>
  );
}

/* Live preview: draws the reel on a canvas and plays the soundtrack in sync. */
export function Preview({ shots, meta, style, ratio, track, own, autoPlay = false, dark = false }) {
  const canvas = useRef(null);
  const raf = useRef(0);
  const audio = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const { w, h } = ratioOf(ratio);
  const per = shotSeconds(style, track);
  const total = shots.length ? reelLength(shots.length, per) : 0;

  const stopAudio = () => { audio.current?.music?.stop(); audio.current?.el?.pause(); audio.current?.ctx?.close().catch(() => {}); audio.current = null; };
  const draw = useCallback((time) => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!shots.length) { ctx.fillStyle = '#0b1610'; ctx.fillRect(0, 0, w, h); return; }
    drawFrame(ctx, w, h, time, shots, meta, style, per);
  }, [shots, meta, style, per, w, h]);

  useEffect(() => { if (!playing) draw(Math.min(t, Math.max(0, total - 0.01)) || 1.2); }, [draw, playing, t, total]);
  useEffect(() => () => { cancelAnimationFrame(raf.current); stopAudio(); }, []);
  useEffect(() => { setPlaying(false); cancelAnimationFrame(raf.current); stopAudio(); }, [style, ratio, track, own, shots.length]);
  useEffect(() => { if (autoPlay && shots.length) play(0); }, [autoPlay, shots.length]); // eslint-disable-line react-hooks/exhaustive-deps

  function play(from = t >= total - 0.05 ? 0 : t) {
    if (!shots.length) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    let music = null; let el = null;
    if (own) { el = new Audio(own.url); el.currentTime = (own.start || 0) + from; el.play().catch(() => {}); } else music = playTrack(ctx, ctx.destination, track, total - from);
    audio.current = { ctx, music, el };
    const start = performance.now() - from * 1000;
    setPlaying(true);
    const tick = () => {
      const now = (performance.now() - start) / 1000;
      if (now >= total) { setT(total); setPlaying(false); stopAudio(); draw(total - 0.01); return; }
      draw(now); setT(now);
      raf.current = requestAnimationFrame(tick);
    };
    tick();
  }
  const pause = () => { cancelAnimationFrame(raf.current); stopAudio(); setPlaying(false); };

  return (
    <div className={`rounded-[28px] p-4 md:p-5 ${dark ? 'bg-white/[0.04]' : 'bg-pine-950'}`}>
      <div className="flex items-center justify-between px-1 pb-3 text-[11px] uppercase tracking-[0.2em] text-white/55"><span><span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-zest-400" />Preview</span><span>{w}×{h}</span></div>
      <div className="grid place-items-center rounded-[20px] bg-black/40 p-3" style={{ minHeight: 360 }}>
        <canvas ref={canvas} width={w} height={h} className="max-h-[560px] w-auto max-w-full rounded-xl" style={{ aspectRatio: `${w}/${h}` }} />
        {!shots.length && <p className="-mt-40 pb-32 text-center text-[13.5px] text-white/55"><ImageIcon size={22} className="mx-auto mb-2" />Add photos to see your reel</p>}
      </div>
      <input type="range" min={0} max={total || 1} step={0.05} value={Math.min(t, total)} onChange={(e) => { pause(); setT(+e.target.value); }} className="mt-4 w-full accent-zest-400" aria-label="Seek" />
      <div className="mt-1 flex items-center justify-between text-[12px] text-white/55"><span>{fmt(t)}</span><span>{fmt(total)}</span></div>
      <div className="mt-3 flex items-center gap-3">
        <button onClick={() => (playing ? pause() : play())} disabled={!shots.length} aria-label={playing ? 'Pause' : 'Play'} className="grid h-12 w-12 place-items-center rounded-full bg-zest-400 text-pine-950">{playing ? <Pause size={20} /> : <Play size={20} className="ml-0.5" />}</button>
        <button onClick={() => { pause(); setT(0); }} aria-label="Restart" className="grid h-10 w-10 place-items-center rounded-full border border-white/15 text-white/80"><RotateCcw size={16} /></button>
        <div className="ml-auto text-right text-[12px] text-white/60"><div className="text-[14px] text-white">{own ? own.name : trackOf(track).name}</div>{ratio} · {STYLES.find((s) => s.key === style)?.name}</div>
      </div>
    </div>
  );
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function ShareCard({ shared, title }) {
  const text = `Watch our Safarnama “${title}”: ${shared.url}`;
  return (
    <div className="mt-5 grid gap-5 rounded-[28px] bg-pine-950 p-6 text-white md:grid-cols-[auto_1fr] md:p-8">
      <img src={shared.qr} alt="QR code for the share link" className="h-44 w-44 rounded-2xl bg-white p-2" />
      <div>
        <div className="text-[12px] uppercase tracking-[0.18em] text-zest-300">Published</div>
        <div className="mt-2 break-all font-heading text-[20px] font-light">{shared.url}</div>
        <div className="mt-5 flex flex-wrap gap-2">
          <CopyButton text={shared.url} label="Copy link" />
          <a href={`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-[#1f9d55] px-3 py-1 text-[12px] font-medium"><MessageCircle size={12} /> WhatsApp</a>
          {navigator.share && <button onClick={() => navigator.share({ title, text, url: shared.url }).catch(() => {})} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[12px]"><Share2 size={12} /> More</button>}
          <a href={shared.qr} download="safarnama-qr.png" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[12px]"><ArrowDown size={12} /> QR image</a>
          <Link to={`/safarnama/${shared.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[12px]">Open the page</Link>
        </div>
      </div>
    </div>
  );
}
