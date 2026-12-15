// One-time (or occasional) build step: find a freely licensed photo for every place in
// src/data/india/*.json and write src/data/india/photos.json.
//
//   cd frontend && npm run photos:india
//
// The website never calls this or any API: it only reads the JSON this script writes.
// Source: each Wikipedia article's lead image, restricted to free licences (pilicense=free),
// with the author and licence from Wikimedia Commons for the on-photo credit.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/data/india');
const API = 'https://en.wikipedia.org/w/api.php';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const UA = 'SafarTravel-photo-builder/1.0';
const NOT_A_PHOTO = /(?<![a-z])(maps?|locator|logo|flag|seal|emblem|coat[_ ]of[_ ]arms|diagram|plan|svg|signature|collage|montage|banner|icon|chart|stamp|coin)(?![a-z])/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(url, params) {
  const qs = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(`${url}?${qs}`, { headers: { 'User-Agent': UA } });
    if (res.ok) return res.json();
    await sleep(1500 * (attempt + 1));
  }
  throw new Error(`${url} failed for ${params.titles || params.gsrsearch}`);
}

const readJson = async (name) => {
  try { return JSON.parse(await readFile(path.join(DIR, name), 'utf8')); } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw new Error(`${name}: ${e.message}`);
  }
};

const stripHtml = (s) => (s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

async function leadImages(titles) {
  const found = {};
  // batches of 20 keep the URL short; a failed batch is skipped (those places fall back to search)
  for (let i = 0; i < titles.length; i += 20) {
    const batch = titles.slice(i, i + 20);
    let data;
    try {
      data = await api(API, {
        action: 'query', redirects: '1', titles: batch.join('|'),
        prop: 'pageimages', piprop: 'thumbnail|name', pithumbsize: '1600', pilicense: 'free',
      });
    } catch (e) { console.warn(`\n  skipped a batch: ${e.message.slice(0, 80)}`); continue; }
    const q = data.query || {};
    // follow normalisation and redirects back to the title we asked for
    const back = {};
    (q.normalized || []).forEach((n) => { back[n.to] = back[n.from] || n.from; });
    (q.redirects || []).forEach((r) => { back[r.to] = back[r.from] || r.from; });
    for (const p of q.pages || []) {
      const asked = back[p.title] || p.title;
      if (p.thumbnail?.source && !NOT_A_PHOTO.test(p.pageimage || '')) {
        found[asked] = { src: p.thumbnail.source, file: p.pageimage, page: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}` };
      }
    }
    process.stdout.write(`  lead images ${Math.min(i + 20, titles.length)}/${titles.length}\r`);
    await sleep(300);
  }
  console.log('');
  return found;
}

async function searchImage(query) {
  const data = await api(API, {
    action: 'query', generator: 'search', gsrsearch: query, gsrlimit: '3', gsrnamespace: '0',
    prop: 'pageimages', piprop: 'thumbnail|name', pithumbsize: '1600', pilicense: 'free',
  });
  const pages = (data.query?.pages || []).sort((a, b) => (a.index || 0) - (b.index || 0));
  const p = pages.find((x) => x.thumbnail?.source && !NOT_A_PHOTO.test(x.pageimage || ''));
  return p ? { src: p.thumbnail.source, file: p.pageimage, page: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}` } : null;
}

async function credits(files) {
  const out = {};
  for (let i = 0; i < files.length; i += 20) {
    const batch = files.slice(i, i + 20);
    let data;
    try {
      data = await api(COMMONS, {
        action: 'query', titles: batch.map((f) => `File:${f}`).join('|'),
        prop: 'imageinfo', iiprop: 'extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName',
      });
    } catch { continue; }
    for (const p of data.query?.pages || []) {
      const meta = p.imageinfo?.[0]?.extmetadata || {};
      const artist = stripHtml(meta.Artist?.value).slice(0, 60);
      const licence = stripHtml(meta.LicenseShortName?.value);
      out[p.title.replace(/^File:/, '').replace(/ /g, '_')] = [artist, licence].filter(Boolean).join(' · ');
    }
    await sleep(300);
  }
  return out;
}

const main = async () => {
  const regions = await Promise.all(['north.json', 'west.json', 'south.json', 'east.json'].map(readJson));
  const states = await readJson('states.json');
  const items = [];
  for (const d of regions.flat()) {
    items.push({ wiki: d.wiki || d.name, hint: `${d.name} ${d.state}` });
    for (const a of d.attractions || []) items.push({ wiki: a.wiki || a.name, hint: `${a.name} ${d.name}` });
  }
  for (const s of states) items.push({ wiki: s.wiki || s.name, hint: `${s.name} India` });
  const titles = [...new Set(items.map((i) => i.wiki).filter(Boolean))];
  console.log(`Finding photos for ${titles.length} places…`);

  const photos = await leadImages(titles);
  const missing = items.filter((i) => !photos[i.wiki]).filter((i, k, arr) => arr.findIndex((x) => x.wiki === i.wiki) === k);
  console.log(`${titles.length - missing.length} found from articles; searching for ${missing.length} more…`);
  for (const m of missing) {
    try {
      const hit = await searchImage(m.hint);
      if (hit) photos[m.wiki] = hit;
    } catch { /* keep the placeholder */ }
    await sleep(250);
  }

  const files = [...new Set(Object.values(photos).map((p) => p.file).filter(Boolean))];
  const credit = await credits(files);
  const out = {};
  for (const title of Object.keys(photos).sort()) {
    const p = photos[title];
    out[title] = {
      src: p.src,
      page: p.file ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(p.file)}` : p.page,
      credit: credit[p.file] ? `${credit[p.file]} via Wikimedia Commons` : 'Wikimedia Commons',
    };
  }
  await writeFile(path.join(DIR, 'photos.json'), `${JSON.stringify(out, null, 1)}\n`);
  const still = titles.filter((t) => !out[t]);
  console.log(`Wrote photos.json: ${Object.keys(out).length}/${titles.length} places have a photo.`);
  if (still.length) console.log(`No free photo found for: ${still.join(', ')}`);
};

main().catch((e) => { console.error(e.message); process.exit(1); });
