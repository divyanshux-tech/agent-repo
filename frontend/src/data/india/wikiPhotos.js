// Runtime fallback for place photos: when photos.json has no entry for a place (the build script
// `npm run photos:india` has not been run, or found nothing), fetch the freely licensed lead image of
// its Wikipedia article in the browser. Free, keyless, CORS-enabled (origin=*).
//
// Requests are batched (up to 50 titles per call), de-duplicated, and cached in localStorage for
// 30 days, so each place costs at most one lookup per device.
import { useEffect, useState } from 'react';

const API = 'https://en.wikipedia.org/w/api.php';
const CACHE_KEY = 'safar:wiki-photos:v1';
const TTL = 30 * 24 * 3600 * 1000;

let cache = {};
try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch { cache = {}; }
const persist = () => {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* storage full: keep in memory */ }
};
const fresh = (e) => e && Date.now() - e.t < TTL;

const listeners = new Map(); // key -> Set<fn>
const queue = new Map();     // title -> { key, hint }
let timer = null;

const shape = (page, width) => {
  const th = page?.thumbnail;
  if (!th?.source) return null;
  return {
    src: th.source.replace(/\/(\d+)px-/, `/${width}px-`),
    page: page.pageimage ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(page.pageimage)}` : `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
    credit: 'Wikimedia Commons',
  };
};

const resolve = (key, value) => {
  cache[key] = { v: value, t: Date.now() };
  (listeners.get(key) || []).forEach((fn) => fn(value));
};

async function searchOne(key, hint, width) {
  const q = new URLSearchParams({
    action: 'query', format: 'json', origin: '*', redirects: '1', prop: 'pageimages', piprop: 'thumbnail|name',
    pithumbsize: String(width), pilicense: 'free', generator: 'search', gsrsearch: hint, gsrlimit: '1',
  });
  try {
    const data = await (await fetch(`${API}?${q}`)).json();
    const page = Object.values(data?.query?.pages || {})[0];
    resolve(key, shape(page, width));
  } catch {
    resolve(key, null);
  }
}

async function flush(width) {
  timer = null;
  const batch = [...queue.entries()].slice(0, 50);
  batch.forEach(([title]) => queue.delete(title));
  if (queue.size) timer = setTimeout(() => flush(width), 0);
  const q = new URLSearchParams({
    action: 'query', format: 'json', origin: '*', redirects: '1', prop: 'pageimages', piprop: 'thumbnail|name',
    pithumbsize: String(width), pilicense: 'free', titles: batch.map(([t]) => t).join('|'),
  });
  let pages = [];
  const alias = {}; // final title -> requested title (normalised + redirected)
  try {
    const data = await (await fetch(`${API}?${q}`)).json();
    pages = Object.values(data?.query?.pages || {});
    [...(data?.query?.normalized || []), ...(data?.query?.redirects || [])].forEach(({ from, to }) => {
      alias[to] = alias[from] || from;
    });
  } catch { /* network: fall through to search per title */ }
  const found = new Set();
  pages.forEach((p) => {
    const asked = alias[p.title] || p.title;
    const entry = batch.find(([t]) => t === asked || t === p.title);
    const photo = shape(p, width);
    if (entry && photo) { found.add(entry[0]); resolve(entry[1].key, photo); }
  });
  batch.filter(([t]) => !found.has(t)).forEach(([, { key, hint }]) => searchOne(key, hint, width));
  persist();
}

/** A Wikipedia lead image for an item that has no baked-in photo, or null while loading / if none. */
export function useWikiPhoto(item, width = 960) {
  const title = item ? (item.wiki || item.name) : null;
  const key = title ? `${title}|${item.destName || item.state || ''}` : null;
  const [photo, setPhoto] = useState(() => (key && fresh(cache[key]) ? cache[key].v : null));

  useEffect(() => {
    if (!key) return undefined;
    if (fresh(cache[key])) { setPhoto(cache[key].v); return undefined; }
    const fn = (v) => setPhoto(v);
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key).add(fn);
    if (!queue.has(title)) {
      const hint = [item.name, item.destName || item.state, 'India'].filter(Boolean).join(' ');
      queue.set(title, { key, hint });
      if (!timer) timer = setTimeout(() => flush(Math.min(Math.max(width, 480), 1280)), 60);
    }
    return () => listeners.get(key)?.delete(fn);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return photo;
}
