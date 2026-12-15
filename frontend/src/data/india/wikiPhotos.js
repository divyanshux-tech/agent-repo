// Runtime photos for places that photos.json doesn't cover (`npm run photos:india` not run yet, or it found
// nothing). Free, keyless and CORS-enabled (origin=*):
//   1. the freely licensed lead image of the place's Wikipedia article (batched, 50 titles per call)
//   2. else a Wikipedia search for "<name> <town/state>", first result that has a free image
//   3. else a Wikimedia Commons file search for the same words
//
// Why it is built this way:
// - Wikimedia serves thumbnails only at standard widths (330, 500, 960, 1280, 1920); other widths fail or
//   are throttled, so every URL is snapped to one of those.
// - Searches go out two at a time; firing dozens at once gets rate-limited, which left most cards blank.
// - Network errors are never cached. "No photo" is cached for 3 days, a found photo for 30.
import { useEffect, useState } from 'react';

const WP = 'https://en.wikipedia.org/w/api.php';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const CACHE_KEY = 'safar:wiki-photos:v2';
const TTL_HIT = 30 * 24 * 3600 * 1000;
const TTL_MISS = 3 * 24 * 3600 * 1000;
const STEPS = [330, 500, 960, 1280, 1920];
const BASE = 1280; // fetch once at this width, derive smaller standard sizes from the URL

export const snapWidth = (w) => STEPS.find((s) => s >= (w || 960)) || 1920;

let cache = {};
try {
  cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {};
  localStorage.removeItem('safar:wiki-photos:v1'); // v1 cached failures for 30 days
} catch { cache = {}; }
let persistTimer = null;
const persist = () => {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* storage full: memory only */ }
  }, 400);
};
const fresh = (e) => e && Date.now() - e.t < (e.v ? TTL_HIT : TTL_MISS);

/** The cached photo at a given width: a thumbnail URL fetched at BASE can be rewritten to any smaller step. */
const sized = (photo, width) => {
  if (!photo) return null;
  const w = snapWidth(width);
  if (w >= BASE || !/\/\d+px-[^/]+$/.test(photo.src)) return photo;
  return { ...photo, src: photo.src.replace(/\/(\d+)px-([^/]+)$/, (m, px, f) => `/${Math.min(Number(px), w)}px-${f}`) };
};

const listeners = new Map(); // key -> Set<fn>
const pending = new Set();   // keys in flight
const queue = new Map();     // title -> { key, hint }
let timer = null;

const done = (key, value, cacheIt = true) => {
  pending.delete(key);
  if (cacheIt) { cache[key] = { v: value, t: Date.now() }; persist(); }
  (listeners.get(key) || []).forEach((fn) => fn(value));
};

const fromPage = (page) => {
  const th = page?.thumbnail;
  if (!th?.source) return null;
  return {
    src: th.source,
    page: page.pageimage ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(page.pageimage)}`
      : `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
    credit: 'Wikimedia Commons',
  };
};

const getJSON = async (base, params) => {
  const r = await fetch(`${base}?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`);
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};

/* ── 2 + 3: searches, two at a time ──────────────────────────────────────── */
const searchQueue = [];
let active = 0;
const pump = () => {
  while (active < 2 && searchQueue.length) {
    const job = searchQueue.shift();
    active += 1;
    job().finally(() => { active -= 1; setTimeout(pump, 120); });
  }
};

async function search(key, hint) {
  try {
    const wp = await getJSON(WP, {
      action: 'query', redirects: '1', prop: 'pageimages', piprop: 'thumbnail|name', pithumbsize: String(BASE),
      pilicense: 'free', generator: 'search', gsrsearch: hint, gsrlimit: '4',
    });
    const pages = Object.values(wp?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
    const hit = pages.map(fromPage).find(Boolean);
    if (hit) { done(key, hit); return; }

    const cm = await getJSON(COMMONS, {
      action: 'query', generator: 'search', gsrnamespace: '6', gsrsearch: `${hint} filetype:bitmap`, gsrlimit: '4',
      prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: String(BASE),
    });
    const files = Object.values(cm?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
    const file = files.find((f) => f.imageinfo?.[0]?.thumburl && (f.imageinfo[0].width || 0) >= 600);
    done(key, file ? {
      src: file.imageinfo[0].thumburl,
      page: file.imageinfo[0].descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(file.title)}`,
      credit: 'Wikimedia Commons',
    } : null);
  } catch {
    done(key, null, false); // network / throttled: try again next visit
  }
}
const enqueueSearch = (key, hint) => { searchQueue.push(() => search(key, hint)); pump(); };

/* ── 1: batched lead images by article title ─────────────────────────────── */
async function flush() {
  timer = null;
  const batch = [...queue.entries()].slice(0, 50);
  batch.forEach(([title]) => queue.delete(title));
  if (queue.size) timer = setTimeout(flush, 250);
  const found = new Set();
  try {
    const data = await getJSON(WP, {
      action: 'query', redirects: '1', prop: 'pageimages', piprop: 'thumbnail|name', pithumbsize: String(BASE),
      pilicense: 'free', titles: batch.map(([t]) => t).join('|'),
    });
    const alias = {}; // final title -> requested title (normalised, then redirected)
    [...(data?.query?.normalized || []), ...(data?.query?.redirects || [])].forEach(({ from, to }) => {
      alias[to] = alias[from] || from;
    });
    Object.values(data?.query?.pages || {}).forEach((p) => {
      const asked = alias[p.title] || p.title;
      const entry = batch.find(([t]) => t === asked || t === p.title);
      const photo = fromPage(p);
      if (entry && photo) { found.add(entry[0]); done(entry[1].key, photo); }
    });
  } catch { /* fall through to search */ }
  batch.filter(([t]) => !found.has(t)).forEach(([, { key, hint }]) => enqueueSearch(key, hint));
}

/* ── galleries: up to 6 Commons photos of one place ──────────────────────── */
const GALLERY_KEY = 'safar:wiki-galleries:v1';
let galleries = {};
try { galleries = JSON.parse(localStorage.getItem(GALLERY_KEY) || '{}') || {}; } catch { galleries = {}; }
const galleryWaiters = new Map();
const BAD_FILE = /(\bmap\b|_map|locator|logo|flag|emblem|diagram|\bicon|coat_of_arms|signature)/i;

async function fetchGallery(query, count) {
  const cm = await getJSON(COMMONS, {
    action: 'query', generator: 'search', gsrnamespace: '6', gsrsearch: `${query} filetype:bitmap`, gsrlimit: '24',
    prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: String(BASE), iiextmetadatafilter: 'Artist|LicenseShortName',
  });
  const files = Object.values(cm?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  return files
    .filter((f) => {
      const ii = f.imageinfo?.[0];
      return ii?.thumburl && (ii.width || 0) >= 800 && (ii.width || 0) >= (ii.height || 0) * 0.9 && !BAD_FILE.test(f.title);
    })
    .slice(0, count)
    .map((f) => {
      const ii = f.imageinfo[0];
      const artist = (ii.extmetadata?.Artist?.value || '').replace(/<[^>]+>/g, '').trim().slice(0, 60);
      const lic = ii.extmetadata?.LicenseShortName?.value || '';
      return {
        src: ii.thumburl, page: ii.descriptionurl,
        credit: [artist, lic].filter(Boolean).join(', ') || 'Wikimedia Commons',
      };
    });
}

/**
 * Up to `count` freely licensed photos of a place from Wikimedia Commons (landscape, ≥800 px, no maps or logos),
 * for card carousels and gem galleries. Cached per device for 30 days. Returns [] while loading.
 */
export function useCommonsGallery(query, count = 6, width = 960) {
  const key = query ? `${query}|${count}` : null;
  const cached = key && galleries[key] && Date.now() - galleries[key].t < TTL_HIT ? galleries[key].v : null;
  const [list, setList] = useState(cached || []);

  useEffect(() => {
    if (!key) { setList([]); return undefined; }
    const hit = galleries[key];
    if (hit && Date.now() - hit.t < (hit.v.length ? TTL_HIT : TTL_MISS)) { setList(hit.v); return undefined; }
    let live = true;
    if (!galleryWaiters.has(key)) {
      galleryWaiters.set(key, new Promise((resolve) => {
        searchQueue.push(() => fetchGallery(query, count)
          .then((v) => {
            galleries[key] = { v, t: Date.now() };
            try { localStorage.setItem(GALLERY_KEY, JSON.stringify(galleries)); } catch { /* full */ }
            resolve(v);
          })
          .catch(() => resolve([]))
          .finally(() => galleryWaiters.delete(key)));
        pump();
      }));
    }
    galleryWaiters.get(key).then((v) => { if (live) setList(v); });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return list.map((p) => sized(p, width));
}

/** A Wikimedia photo for an item with no baked-in photo, or null while loading / if there is none. */
export function useWikiPhoto(item, width = 960) {
  const title = item && !item.noFetch ? (item.wiki || item.name) : null;
  const place = item ? (item.destName || item.state || '') : '';
  const key = title ? `${title}|${place}` : null;
  const [photo, setPhoto] = useState(() => (key && fresh(cache[key]) ? cache[key].v : null));

  useEffect(() => {
    if (!key) { setPhoto(null); return undefined; }
    if (fresh(cache[key])) { setPhoto(cache[key].v); return undefined; }
    setPhoto(null);
    const fn = (v) => setPhoto(v);
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key).add(fn);
    if (!pending.has(key)) {
      pending.add(key);
      const hint = [item.name, place || 'India'].filter(Boolean).join(' ');
      if (queue.has(title)) enqueueSearch(key, hint); // same title, different place: search directly
      else {
        queue.set(title, { key, hint });
        if (!timer) timer = setTimeout(flush, 60);
      }
    }
    return () => listeners.get(key)?.delete(fn);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return sized(photo, width);
}
