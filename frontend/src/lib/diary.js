// Safarnama: the engine behind /safarnama.
//  - readExif: when and where each photo was taken (JPEG EXIF), so Safar can name and order the shots itself
//  - shelf: photos + settings kept on this device (IndexedDB) until the traveller publishes
//  - music: original soundtracks synthesised live with Web Audio (no copyrighted songs), or the traveller's own file
//  - drawFrame / recordReel: the reel is drawn on a canvas and recorded with MediaRecorder, all in the browser
//  - compose / publish / fetchDiary: the backend (/api/v2/diary) writes captions with the LLM and hosts share links
import { API_URL } from './api';
import { authHeaders } from './identity';

/* ── EXIF: DateTimeOriginal + GPS from a JPEG, without a library ── */
export async function readExif(file) {
  try {
    const buf = await file.slice(0, 256 * 1024).arrayBuffer();
    const v = new DataView(buf);
    if (v.getUint16(0) !== 0xffd8) return {};
    let off = 2;
    while (off + 4 < v.byteLength) {
      const marker = v.getUint16(off);
      const len = v.getUint16(off + 2);
      if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) return parseTiff(v, off + 10);
      if ((marker & 0xff00) !== 0xff00) break;
      off += 2 + len;
    }
  } catch { /* not a JPEG or truncated */ }
  return {};
}

function parseTiff(v, start) {
  const le = v.getUint16(start) === 0x4949;
  const u16 = (o) => v.getUint16(start + o, le);
  const u32 = (o) => v.getUint32(start + o, le);
  const ifd = (o) => {
    const out = {};
    const n = u16(o);
    for (let i = 0; i < n; i += 1) {
      const e = o + 2 + i * 12;
      out[u16(e)] = { type: u16(e + 2), count: u32(e + 4), at: e + 8 };
    }
    return out;
  };
  const rational = (o) => u32(o) / (u32(o + 4) || 1);
  const ascii = (t) => {
    const o = t.count > 4 ? u32(t.at) : t.at;
    let s = '';
    for (let i = 0; i < t.count - 1; i += 1) s += String.fromCharCode(v.getUint8(start + o + i));
    return s;
  };
  const out = {};
  const ifd0 = ifd(u32(4));
  if (ifd0[0x8769]) {
    const ex = ifd(u32(ifd0[0x8769].at));
    const t = ex[0x9003] || ex[0x9004];
    if (t) {
      const m = ascii(t).match(/(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/);
      if (m) out.taken = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).toISOString();
    }
  }
  if (ifd0[0x8825]) {
    const g = ifd(u32(ifd0[0x8825].at));
    const dms = (t) => { const o = u32(t.at); return rational(o) + rational(o + 8) / 60 + rational(o + 16) / 3600; };
    if (g[2] && g[4]) {
      const lat = dms(g[2]) * (String.fromCharCode(v.getUint8(start + g[1].at)) === 'S' ? -1 : 1);
      const lon = dms(g[4]) * (String.fromCharCode(v.getUint8(start + g[3].at)) === 'W' ? -1 : 1);
      if (Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon)) { out.lat = +lat.toFixed(5); out.lon = +lon.toFixed(5); }
    }
  }
  return out;
}

const placeCache = new Map();
/** "Amer, Jaipur" for a GPS point (OpenStreetMap Nominatim, one request a second as their policy asks). */
let lastCall = 0;
export async function placeName(lat, lon) {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  if (placeCache.has(key)) return placeCache.get(key);
  const wait = Math.max(0, lastCall + 1100 - Date.now());
  lastCall = Date.now() + wait;
  await new Promise((r) => setTimeout(r, wait));
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=${lat}&lon=${lon}`, { headers: { 'Accept-Language': 'en' } });
    const j = await r.json();
    const a = j.address || {};
    const spot = j.name || a.tourism || a.attraction || a.suburb || a.village || a.hamlet || '';
    const town = a.city || a.town || a.village || a.county || a.state_district || '';
    const name = [spot, town].filter((x, i, arr) => x && arr.indexOf(x) === i).join(', ') || a.state || '';
    placeCache.set(key, name);
    return name;
  } catch { return ''; }
}

export function km(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/* ── shelf: IndexedDB for photos, localStorage for settings ── */
const DB = 'safar-safarnama';
const openDb = () => new Promise((resolve, reject) => {
  const req = indexedDB.open(DB, 1);
  req.onupgradeneeded = () => req.result.createObjectStore('shots', { keyPath: 'id' });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
const tx = async (mode, fn) => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction('shots', mode);
    const out = fn(t.objectStore('shots'));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
};
export const shelf = {
  all: () => tx('readonly', (s) => s.getAll()).catch(() => []),
  put: (shot) => tx('readwrite', (s) => s.put(shot)).catch(() => null),
  remove: (id) => tx('readwrite', (s) => s.delete(id)).catch(() => null),
  clear: () => tx('readwrite', (s) => s.clear()).catch(() => null),
};
const SETTINGS = 'safar:safarnama';
export const loadSettings = () => { try { return JSON.parse(localStorage.getItem(SETTINGS)) || {}; } catch { return {}; } };
export const saveSettings = (s) => { try { localStorage.setItem(SETTINGS, JSON.stringify(s)); } catch { /* full */ } };

/* ── looks, sizes, soundtracks ── */
export const STYLES = [
  { key: 'reel', name: 'Trending reel', blurb: 'Fast cuts on the beat, punch-in zooms, a flash on each cut' },
  { key: 'film', name: '35mm film', blurb: 'Letterbox, grain, warm grade and sprocket edges' },
  { key: 'polaroid', name: 'Polaroid vlog', blurb: 'Tilted prints on paper with captions and GPS stamps' },
  { key: 'gallery', name: 'Gallery', blurb: 'Slow drift, wide margins, quiet editorial type' },
];
export const RATIOS = [
  { key: '9:16', w: 720, h: 1280, label: 'Reels / Shorts', top: true },
  { key: '4:5', w: 864, h: 1080, label: 'Instagram portrait' },
  { key: '1:1', w: 1080, h: 1080, label: 'Square' },
  { key: '16:9', w: 1280, h: 720, label: 'YouTube / landscape' },
  { key: '4:3', w: 1200, h: 900, label: 'Classic' },
];
export const TRACKS = [
  { key: 'raga', name: 'Bhupali dusk', mood: 'Tanpura drone and a slow pentatonic melody', bpm: 72 },
  { key: 'highway', name: 'Desert highway', mood: 'Driving beat, warm bass, bright arpeggios', bpm: 104 },
  { key: 'monsoon', name: 'Monsoon window', mood: 'Rain, soft chords, a gentle bell line', bpm: 64 },
  { key: 'lofi', name: 'Chai lo-fi', mood: 'Dusty drums and mellow keys', bpm: 84 },
  { key: 'none', name: 'No music', mood: 'Silent reel', bpm: 90 },
];
export const trackOf = (k) => TRACKS.find((t) => t.key === k) || TRACKS[0];
export const ratioOf = (k) => RATIOS.find((r) => r.key === k) || RATIOS[0];

/** Seconds each photo stays on screen: a whole number of beats. */
export const shotSeconds = (style, track) => {
  const beat = 60 / (trackOf(track).bpm || 90);
  return beat * (style === 'reel' ? 2 : style === 'gallery' ? 6 : 4);
};

/* Original music, scheduled on an AudioContext. Returns { stop }. */
const SA = 220; // A3 as Sa
const ratio = { S: 1, R: 9 / 8, G: 5 / 4, P: 3 / 2, D: 5 / 3, S2: 2, R2: 9 / 4, G2: 5 / 2 };
export function playTrack(ctx, dest, key, seconds, t0 = ctx.currentTime + 0.05) {
  if (key === 'none') return { stop() {} };
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, t0);
  master.gain.linearRampToValueAtTime(0.8, t0 + 1.5);
  master.gain.setValueAtTime(0.8, t0 + Math.max(2, seconds - 2));
  master.gain.linearRampToValueAtTime(0, t0 + seconds);
  master.connect(dest);
  const nodes = [];
  const end = t0 + seconds;
  const note = (freq, at, dur, { type = 'sine', vol = 0.18, attack = 0.01, release = 0.3, cutoff } = {}) => {
    if (at > end) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, at + dur + release);
    let out = o.connect(g);
    if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; out = out.connect(f); }
    out.connect(master);
    o.start(at); o.stop(at + dur + release + 0.05);
    nodes.push(o);
  };
  const noise = (at, dur, { vol = 0.2, hp = 1000, lp = 12000 } = {}) => {
    if (at > end) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ctx.createBufferSource(); s.buffer = b;
    const h = ctx.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = hp;
    const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(h).connect(l).connect(g).connect(master);
    s.start(at); nodes.push(s);
  };
  const kick = (at) => {
    if (at > end) return;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.setValueAtTime(140, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.18);
    g.gain.setValueAtTime(0.7, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    o.connect(g).connect(master); o.start(at); o.stop(at + 0.32); nodes.push(o);
  };
  const { bpm } = trackOf(key);
  const beat = 60 / bpm;
  const bars = Math.ceil(seconds / (beat * 4)) + 1;

  if (key === 'raga') {
    for (let t = t0; t < end; t += beat * 2) { // tanpura: Pa, Sa', Sa', Sa
      [[ratio.P / 2, 0], [ratio.S2 / 2, 0.5], [ratio.S2 / 2, 1], [ratio.S / 2, 1.5]].forEach(([r, k]) => note(SA * r, t + k * beat, beat * 1.6, { type: 'sawtooth', vol: 0.05, attack: 0.08, release: 1.2, cutoff: 900 }));
    }
    const phrase = ['G', 'R', 'S', 'D', 'S', 'R', 'G', 'P', 'G', 'D', 'P', 'G', 'R', 'S', 'R', 'G'];
    const low = { D: ratio.D / 2 };
    phrase.forEach((n, i) => { // a Bhupali phrase, repeated with breath
      for (let rep = 0; rep < bars / 4; rep += 1) {
        const at = t0 + 2 * beat + (rep * phrase.length + i) * beat;
        if (i % 8 !== 7) note(SA * 2 * (i === 3 ? low.D : ratio[n]), at, beat * 0.9, { type: 'triangle', vol: 0.12, attack: 0.04, release: 0.6 });
      }
    });
  } else if (key === 'highway') {
    const prog = [[1, 1.25, 1.5], [0.889, 1.111, 1.333], [0.75, 0.944, 1.125], [0.844, 1.0, 1.266]];
    for (let b = 0; b < bars; b += 1) {
      const chord = prog[b % 4];
      for (let q = 0; q < 4; q += 1) {
        const at = t0 + (b * 4 + q) * beat;
        kick(at);
        if (q % 2) noise(at, 0.12, { vol: 0.12, hp: 2500 });
        noise(at + beat / 2, 0.04, { vol: 0.05, hp: 7000 });
        note(SA / 2 * chord[0], at, beat * 0.8, { type: 'sawtooth', vol: 0.09, cutoff: 500, release: 0.1 });
        for (let s = 0; s < 4; s += 1) note(SA * 2 * chord[(q + s) % 3], at + (s * beat) / 4, beat / 4, { type: 'square', vol: 0.03, cutoff: 3000, release: 0.05 });
      }
    }
  } else if (key === 'monsoon') {
    for (let t = t0; t < end; t += 0.5) noise(t, 0.6, { vol: 0.05, hp: 800, lp: 5000 });
    const chords = [[1, 1.25, 1.5, 1.875], [0.75, 0.9375, 1.125, 1.5], [0.833, 1, 1.25, 1.5], [0.667, 0.833, 1, 1.25]];
    for (let b = 0; b < bars; b += 1) {
      const at = t0 + b * 4 * beat;
      chords[b % 4].forEach((r) => note(SA * r, at, beat * 3.5, { type: 'sine', vol: 0.05, attack: 0.8, release: 1.5 }));
      [0, 1.5, 2.5].forEach((k, i) => note(SA * 4 * chords[b % 4][(i + b) % 4], at + k * beat, 0.2, { type: 'sine', vol: 0.05, release: 1.2 }));
    }
  } else if (key === 'lofi') {
    const chords = [[1, 1.2, 1.5, 1.8], [0.889, 1.067, 1.333, 1.6], [0.75, 0.9, 1.125, 1.35], [0.8, 1, 1.2, 1.5]];
    for (let b = 0; b < bars; b += 1) {
      const at = t0 + b * 4 * beat;
      chords[b % 4].forEach((r) => note(SA * r, at, beat * 3.6, { type: 'triangle', vol: 0.045, attack: 0.03, release: 0.8, cutoff: 1800 }));
      [0, 2.5].forEach((k) => kick(at + k * beat));
      [1, 3].forEach((k) => noise(at + k * beat, 0.18, { vol: 0.1, hp: 1500, lp: 6000 }));
      for (let e = 0; e < 8; e += 1) noise(at + e * beat / 2 + (e % 2 ? 0.03 : 0), 0.03, { vol: 0.035, hp: 8000 });
    }
  }
  return { stop() { nodes.forEach((n) => { try { n.stop(); } catch { /* done */ } }); try { master.disconnect(); } catch { /* done */ } } };
}

/* ── drawing one frame of the reel ── */
const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

function cover(ctx, img, x, y, w, h, zoom = 1, dx = 0, dy = 0) {
  const s = Math.max(w / img.width, h / img.height) * zoom;
  const iw = img.width * s; const ih = img.height * s;
  ctx.drawImage(img, x + (w - iw) / 2 + dx * (iw - w) / 2, y + (h - ih) / 2 + dy * (ih - h) / 2, iw, ih);
}

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/); const lines = []; let line = '';
  words.forEach((w) => { const t = line ? `${line} ${w}` : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

/**
 * Draw the reel at time t (seconds). shots: [{img, caption, place, lat, lon}], meta: {title, travellers, tagline}.
 * Timeline: 2.5 s title card, then each shot for `per` seconds, then a 2.5 s end card.
 */
export function drawFrame(ctx, W, H, t, shots, meta, style, per) {
  const intro = 2.5; const outro = 2.5;
  const total = intro + shots.length * per + outro;
  const u = Math.min(W, H) / 720;
  ctx.save();
  ctx.fillStyle = style === 'polaroid' ? '#efe7d6' : style === 'gallery' ? '#f4f1ea' : '#0b1610';
  ctx.fillRect(0, 0, W, H);

  const font = (size, weight = 300) => `${weight} ${Math.round(size * u)}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const dark = style === 'polaroid' || style === 'gallery';
  const ink = dark ? '#0b1610' : '#ffffff';

  if (t < intro || t >= total - outro) {
    const end = t >= total - outro;
    const k = end ? (t - (total - outro)) / outro : t / intro;
    const bg = shots[end ? shots.length - 1 : 0]?.img;
    if (bg && !dark) { ctx.globalAlpha = 0.35; cover(ctx, bg, 0, 0, W, H, 1.1 + k * 0.05); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(11,22,16,0.55)'; ctx.fillRect(0, 0, W, H); }
    ctx.globalAlpha = Math.min(1, k * 3) * (end ? 1 : Math.min(1, (intro - t) * 2 + 0.2));
    ctx.fillStyle = ink; ctx.textAlign = 'center';
    ctx.font = font(13, 500); ctx.fillStyle = dark ? '#3b6e3a' : '#d7f26b';
    ctx.fillText(end ? 'A SAFARNAMA' : (meta.travellers ? meta.travellers.toUpperCase() : 'SAFARNAMA'), W / 2, H / 2 - 70 * u);
    ctx.fillStyle = ink; ctx.font = font(48, 300);
    wrap(ctx, end ? 'Till the next safar' : meta.title || 'Our trip', W * 0.82).forEach((l, i) => ctx.fillText(l, W / 2, H / 2 + i * 56 * u));
    if (!end && meta.tagline) { ctx.font = font(16); ctx.globalAlpha *= 0.75; ctx.fillText(meta.tagline.slice(0, 60), W / 2, H / 2 + 110 * u); }
    if (end) { ctx.font = font(14); ctx.globalAlpha *= 0.7; ctx.fillText('made with Safar', W / 2, H / 2 + 60 * u); }
    ctx.restore();
    return total;
  }

  const i = Math.min(shots.length - 1, Math.floor((t - intro) / per));
  const p = (t - intro - i * per) / per; // 0..1 inside this shot
  const shot = shots[i];
  const prev = shots[i - 1];
  const tr = style === 'reel' ? 0.12 : 0.22; // cross-fade share
  const drift = (s, q) => ({ zoom: 1.04 + q * (style === 'reel' ? 0.12 : 0.07), dx: (s % 2 ? -1 : 1) * (q - 0.5) * 0.35, dy: ((s >> 1) % 2 ? -1 : 1) * (q - 0.5) * 0.2 });

  const paint = (s, img, q, alpha) => {
    if (!img) return;
    ctx.globalAlpha = alpha;
    const d = drift(s, q);
    if (style === 'polaroid') {
      const pw = Math.min(W, H) * 0.72; const ph = pw * 1.18;
      ctx.save(); ctx.translate(W / 2, H / 2 - 20 * u); ctx.rotate(((s % 3) - 1) * 0.045 + (q - 0.5) * 0.02);
      ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 30 * u; ctx.fillStyle = '#fff';
      ctx.fillRect(-pw / 2, -ph / 2, pw, ph); ctx.shadowBlur = 0;
      ctx.save(); ctx.beginPath(); ctx.rect(-pw / 2 + 18 * u, -ph / 2 + 18 * u, pw - 36 * u, pw - 36 * u); ctx.clip();
      cover(ctx, img, -pw / 2 + 18 * u, -ph / 2 + 18 * u, pw - 36 * u, pw - 36 * u, d.zoom, d.dx, d.dy); ctx.restore();
      ctx.fillStyle = '#2a2a2a'; ctx.textAlign = 'center'; ctx.font = `italic ${font(22, 400).replace(/^400 /, '')}`;
      ctx.fillText((shots[s].caption || shots[s].place || '').slice(0, 34), 0, ph / 2 - 60 * u);
      if (shots[s].lat) { ctx.font = font(12, 500); ctx.fillStyle = '#9a6b2f'; ctx.fillText(`${shots[s].lat.toFixed(4)}° N, ${shots[s].lon.toFixed(4)}° E`, 0, ph / 2 - 30 * u); }
      ctx.restore();
    } else if (style === 'gallery') {
      const m = Math.min(W, H) * 0.08;
      ctx.save(); ctx.beginPath(); ctx.rect(m, m, W - 2 * m, H - 2 * m - 70 * u); ctx.clip();
      cover(ctx, img, m, m, W - 2 * m, H - 2 * m - 70 * u, 1 + q * 0.05, d.dx * 0.5, 0); ctx.restore();
    } else {
      cover(ctx, img, 0, 0, W, H, d.zoom, d.dx, d.dy);
    }
  };

  if (prev && p < tr && style !== 'reel') paint(i - 1, prev.img, 1, 1);
  paint(i, shot.img, p, prev && p < tr && style !== 'reel' ? ease(p / tr) : 1);
  ctx.globalAlpha = 1;

  if (style === 'reel' && p < 0.06) { ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - p / 0.06)})`; ctx.fillRect(0, 0, W, H); }
  if (style === 'film') {
    const bar = H * 0.11;
    ctx.fillStyle = 'rgba(255,170,90,0.07)'; ctx.fillRect(0, 0, W, H);
    for (let g = 0; g < 400; g += 1) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
    ctx.fillStyle = '#2b2b2b';
    for (let x = ((t * 120) % 40) - 40; x < W; x += 40) { ctx.fillRect(x + 8, bar * 0.3, 18, bar * 0.35); ctx.fillRect(x + 8, H - bar * 0.65, 18, bar * 0.35); }
  }

  // caption
  if (style !== 'polaroid') {
    const text = shot.caption || shot.place || '';
    const a = Math.min(1, p * 5) * Math.min(1, (1 - p) * 6);
    ctx.globalAlpha = a; ctx.textAlign = 'left';
    if (style === 'gallery') {
      const m = Math.min(W, H) * 0.08;
      ctx.fillStyle = '#0b1610'; ctx.font = font(22, 300); ctx.fillText(text.slice(0, 48), m, H - m - 22 * u);
      ctx.fillStyle = '#6b7f6e'; ctx.font = font(12, 500); ctx.fillText(`${String(i + 1).padStart(2, '0')} / ${String(shots.length).padStart(2, '0')}${shot.place && shot.caption ? `  ·  ${shot.place.toUpperCase()}` : ''}`, m, H - m + 4 * u);
    } else if (text) {
      const grad = ctx.createLinearGradient(0, H * 0.6, 0, H);
      grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,0.6)');
      ctx.fillStyle = grad; ctx.globalAlpha = 1; ctx.fillRect(0, H * 0.6, W, H * 0.4); ctx.globalAlpha = a;
      const base = style === 'film' ? H - H * 0.11 - 30 * u : H - 60 * u;
      ctx.fillStyle = '#fff'; ctx.font = font(30, 400);
      const lines = wrap(ctx, text, W - 80 * u);
      lines.forEach((l, k) => ctx.fillText(l, 40 * u, base - (lines.length - 1 - k) * 36 * u));
      if (shot.place && shot.caption) { ctx.font = font(13, 500); ctx.fillStyle = '#d7f26b'; ctx.fillText(`📍 ${shot.place}`.slice(0, 50), 40 * u, base - lines.length * 36 * u - 6 * u); }
    }
  }
  if (style === 'reel') { ctx.globalAlpha = 1; ctx.fillStyle = '#d7f26b'; ctx.fillRect(0, 0, W * ((t - intro) / (shots.length * per)), 4 * u); }
  ctx.restore();
  return total;
}

export const reelLength = (n, per) => 2.5 + n * per + 2.5;

export const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

/** Record the reel to a video file in real time. onProgress(0..1). Returns {blob, ext}. */
export async function recordReel({ shots, meta, style, ratio, track, ownAudio, onProgress }) {
  const { w, h } = ratioOf(ratio);
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const per = shotSeconds(style, track);
  const total = reelLength(shots.length, per);
  const stream = canvas.captureStream(30);
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const actx = new Ctx();
  const dest = actx.createMediaStreamDestination();
  let music = { stop() {} };
  let el = null;
  if (ownAudio) {
    el = new Audio(ownAudio.url); el.crossOrigin = 'anonymous'; el.currentTime = ownAudio.start || 0;
    actx.createMediaElementSource(el).connect(dest);
  } else {
    music = playTrack(actx, dest, track, total);
  }
  dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
  const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  if (!mime) throw new Error('This browser can’t record video. Try Chrome or Edge on a computer.');
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => { rec.onstop = r; });
  rec.start(500);
  if (el) await el.play().catch(() => {});
  const start = performance.now();
  await new Promise((resolve) => {
    const tick = () => {
      const t = (performance.now() - start) / 1000;
      drawFrame(ctx, w, h, Math.min(t, total - 0.01), shots, meta, style, per);
      onProgress?.(Math.min(1, t / total));
      if (t >= total) resolve(); else requestAnimationFrame(tick);
    };
    tick();
  });
  rec.stop(); music.stop(); el?.pause();
  await done;
  actx.close();
  return { blob: new Blob(chunks, { type: mime.split(';')[0] }), ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' };
}

/* ── backend ── */
export async function compose({ places, title, travellers, mood = 'warm', language = 'en' }) {
  const r = await fetch(`${API_URL}/api/v2/diary/compose`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ places, title, travellers, mood, language }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof j.detail === 'string' ? j.detail : 'Safar couldn’t write captions right now.');
  return j;
}

export async function publish(details, files) {
  const form = new FormData();
  form.append('data', JSON.stringify(details));
  files.forEach((f, i) => form.append('photos', f, `shot-${i + 1}.jpg`));
  const r = await fetch(`${API_URL}/api/v2/diary`, { method: 'POST', body: form, headers: await authHeaders() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof j.detail === 'string' ? j.detail : 'Couldn’t publish the diary.');
  return j.diary;
}

export async function fetchDiary(id) {
  const r = await fetch(`${API_URL}/api/v2/diary/${encodeURIComponent(id)}`);
  if (!r.ok) return null;
  return (await r.json()).diary;
}

export async function myDiaries() {
  try {
    const r = await fetch(`${API_URL}/api/v2/diary/mine`, { headers: await authHeaders() });
    return r.ok ? (await r.json()).diaries || [] : [];
  } catch { return []; }
}

export const diaryPhotoUrl = (u) => (u?.startsWith('/api/') ? `${API_URL}${u}` : u);
