/* Background music for the homepage hero: the same three tracks the SafarX site plays
   (public/audio/ambient-*.mp3), at 20% volume, a random track after each one ends.
   Browsers only allow audio after a click, so it starts from the speaker button or from
   the first click on a place thumbnail, unless the visitor has switched it off. */

const TRACKS = ['/audio/ambient-1.mp3', '/audio/ambient-2.mp3', '/audio/ambient-3.mp3'];
const KEY = 'safar:hero-sound';
const VOLUME = 0.2;

let el = null;
let fadeTimer = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn(isPlaying()));

const pick = (last = '') => {
  const options = TRACKS.filter((t) => !last.endsWith(t));
  const list = options.length ? options : TRACKS;
  return list[Math.floor(Math.random() * list.length)];
};

function player() {
  if (typeof window === 'undefined') return null;
  if (!el) {
    el = new Audio();
    el.preload = 'auto';
    el.volume = 0;
    el.addEventListener('ended', () => { el.src = pick(el.src); el.play().catch(() => {}); });
    el.addEventListener('play', emit);
    el.addEventListener('pause', emit);
  }
  return el;
}

function fade(to, ms, done) {
  clearInterval(fadeTimer);
  const a = player();
  const from = a.volume;
  const steps = Math.max(1, Math.round(ms / 40));
  let i = 0;
  fadeTimer = setInterval(() => {
    i += 1;
    a.volume = Math.min(1, Math.max(0, from + ((to - from) * i) / steps));
    if (i >= steps) { clearInterval(fadeTimer); done?.(); }
  }, 40);
}

export const isPlaying = () => Boolean(el && !el.paused);
export const switchedOff = () => { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } };

export function startMusic() {
  const a = player();
  if (!a) return;
  try { localStorage.setItem(KEY, 'on'); } catch { /* private mode */ }
  if (!a.src) a.src = pick();
  a.play().then(() => fade(VOLUME, 1200)).catch(() => {});
}

export function stopMusic() {
  try { localStorage.setItem(KEY, 'off'); } catch { /* private mode */ }
  if (!el) return;
  fade(0, 600, () => el.pause());
}

/** Pause without remembering it as the visitor's choice (e.g. when leaving the page). */
export function pauseMusic() {
  if (el && !el.paused) fade(0, 400, () => el.pause());
}

export function onMusicChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
