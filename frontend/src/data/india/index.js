// Things to do in India: everything the explore pages show, as static data.
// No API or model calls at runtime: content is hand-written JSON in this folder, and photos.json
// (built once by `npm run photos:india`) maps each Wikipedia title to a freely licensed photo.

import north from './north.json';
import west from './west.json';
import south from './south.json';
import east from './east.json';
import statesData from './states.json';
import experiencesData from './experiences.json';
import photosData from './photos.json';
import { IMG } from '../../components/brand/media';

export const REGIONS = [
  { key: 'north', label: 'North' },
  { key: 'west', label: 'West' },
  { key: 'central', label: 'Central' },
  { key: 'south', label: 'South' },
  { key: 'east', label: 'East' },
  { key: 'northeast', label: 'Northeast' },
  { key: 'islands', label: 'Islands' },
];

export const INTERESTS = [
  { key: 'heritage', label: 'Heritage & forts', blurb: 'Forts, palaces, tombs and ruins', icon: 'Landmark' },
  { key: 'spiritual', label: 'Temples & faith', blurb: 'Ghats, temples, gurdwaras, monasteries', icon: 'Flame' },
  { key: 'mountains', label: 'Mountains & snow', blurb: 'Hill stations, passes and high valleys', icon: 'MountainSnow' },
  { key: 'beaches', label: 'Beaches & islands', blurb: 'Coves, coasts and coral', icon: 'Waves' },
  { key: 'wildlife', label: 'Wildlife & safaris', blurb: 'Tigers, rhinos, lions and birds', icon: 'PawPrint' },
  { key: 'water', label: 'Lakes & backwaters', blurb: 'Houseboats, lakes, rivers, waterfalls', icon: 'Droplets' },
  { key: 'nature', label: 'Nature & gardens', blurb: 'Forests, meadows, tea and coffee country', icon: 'Trees' },
  { key: 'adventure', label: 'Adventure', blurb: 'Treks, rafting, paragliding, diving', icon: 'Tent' },
  { key: 'food', label: 'Food trails', blurb: 'Street food, thalis and old bazaars', icon: 'UtensilsCrossed' },
  { key: 'culture', label: 'Culture & crafts', blurb: 'Festivals, art, music and markets', icon: 'Palette' },
];

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December'];

const slugify = (s) => (s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* ── destinations, states, attractions ─────────────────────────────────────── */
const asList = (x) => (Array.isArray(x) ? x : []);

export const STATES = asList(statesData).map((s) => ({ ...s, slug: s.slug || slugify(s.name) }));
const stateBySlug = new Map(STATES.map((s) => [s.slug, s]));
const stateByName = new Map(STATES.map((s) => [norm(s.name), s]));

const seen = new Set();
export const DESTINATIONS = [...asList(north), ...asList(west), ...asList(south), ...asList(east)]
  .map((d) => ({ ...d, slug: d.slug || slugify(d.name) }))
  .filter((d) => (seen.has(d.slug) ? false : seen.add(d.slug)))
  .map((d) => {
    const st = stateByName.get(norm(d.state));
    return {
      ...d,
      stateSlug: st ? st.slug : slugify(d.state),
      region: d.region || st?.region,
      interests: asList(d.interests),
      bestMonths: asList(d.bestMonths),
      attractions: asList(d.attractions).map((a) => ({
        ...a, slug: a.slug || slugify(a.name), interests: asList(a.interests), highlights: asList(a.highlights),
        goodToKnow: asList(a.goodToKnow), destSlug: d.slug || slugify(d.name), destName: d.name, state: d.state,
      })),
    };
  });

const destBySlug = new Map(DESTINATIONS.map((d) => [d.slug, d]));
export const ATTRACTIONS = DESTINATIONS.flatMap((d) => d.attractions);

// the activity catalogue pads itself with generic "filler-activity-N" rows (state "Multiple"): not real experiences
export const EXPERIENCES = asList(experiencesData)
  .filter((e) => !String(e.id).startsWith('filler-') && e.state && e.state !== 'Multiple');

export const getState = (slug) => stateBySlug.get(slug) || stateByName.get(norm(slug)) || null;
export const getDestination = (slug) => destBySlug.get(slug) || null;
export const getAttraction = (destSlug, slug) => getDestination(destSlug)?.attractions.find((a) => a.slug === slug) || null;
export const destinationsInState = (state) => DESTINATIONS.filter((d) => d.stateSlug === state.slug);

/* ── links ─────────────────────────────────────────────────────────────────── */
export const linkTo = {
  home: () => '/things-to-do',
  state: (s) => `/things-to-do/state/${s.slug || s}`,
  dest: (d) => `/things-to-do/${d.slug || d}`,
  attraction: (a) => `/things-to-do/${a.destSlug}/${a.slug}`,
  interest: (k) => `/things-to-do/interest/${k}`,
  saved: () => '/things-to-do/saved',
  plan: (q) => `/chat?q=${encodeURIComponent(q)}`,
  see360: (place) => `/voice?place=${encodeURIComponent(place)}`,
};

/* ── photos ────────────────────────────────────────────────────────────────── */
// Verified Unsplash photos already used on the homepage, for places that have one.
const KNOWN = [
  [/^(taj mahal)$/, IMG.tajClassic], [/^agra$/, IMG.tajReflection], [/hawa mahal/, IMG.hawaMahalNight],
  [/^jaipur$/, IMG.hawaMahalNight], [/golden temple|harmandir/, IMG.goldenTemple], [/^amritsar$/, IMG.goldenTemple],
  [/goa/, IMG.goaBeach], [/gateway of india/, IMG.gatewayMumbai], [/^mumbai$/, IMG.gatewayMumbai],
  [/^varanasi$|dashashwamedh/, IMG.varanasiGhats], [/^leh$/, IMG.ladakhRoad], [/india gate/, IMG.indiaGate],
  [/^(new )?delhi$/, IMG.indiaGate], [/alleppey|alappuzha/, IMG.keralaHouseboat], [/dal lake|^srinagar$/, IMG.dalLake],
  [/^gulmarg$|^pahalgam$/, IMG.kashmirMeadow], [/^shimla$/, IMG.shimla], [/jaisalmer/, IMG.jaisalmer],
  [/^kolkata$/, IMG.kolkataTram], [/victoria memorial/, IMG.victoriaMemorial],
];
const PHOTOS = photosData && typeof photosData === 'object' ? photosData : {};

/** { src, credit, page } for a place or attraction, or null (the UI draws a placeholder). */
export const photoFor = (item, width = 960) => {
  if (!item) return null;
  // the photo builder keys each photo by the item's Wikipedia title, or by its name when it has none
  const p = PHOTOS[item.wiki || item.name];
  if (p && p.src) {
    const src = width && p.src.includes('/thumb/')
      ? p.src.replace(/\/(\d+)px-([^/]+)$/, (m, w, f) => `/${Math.min(Number(w), width)}px-${f}`) : p.src;
    return { src, credit: p.credit || 'Wikimedia Commons', page: p.page };
  }
  const n = norm(item.name);
  const known = KNOWN.find(([rx]) => rx.test(n));
  return known ? { src: known[1](width), credit: 'Unsplash' } : null;
};

/** Photos for a destination's gallery: its own, then its attractions'. */
export const galleryFor = (dest, width = 1280) => {
  const out = [];
  const add = (item, label) => {
    const p = photoFor(item, width);
    if (p && !out.some((o) => o.src === p.src)) out.push({ ...p, label, item });
  };
  add(dest, dest.name);
  dest.attractions.forEach((a) => add(a, a.name));
  return out;
};

/* ── experiences (typical prices from the activity catalogue) ─────────────── */
export const experiencesFor = (dest) => {
  const keys = [norm(dest.name), norm(dest.slug), ...(dest.slug.split('-').filter((w) => w.length > 3))];
  const local = EXPERIENCES.filter((e) => asList(e.regions).some((r) => keys.some((k) => norm(r) === k || norm(r).includes(k))));
  const inState = EXPERIENCES.filter((e) => norm(e.state) === norm(dest.state) && !local.includes(e));
  return { local, inState };
};

export const expDestination = (e) => {
  const regs = asList(e.regions).map(norm);
  return DESTINATIONS.find((d) => regs.includes(norm(d.name)) || regs.includes(norm(d.slug)))
    || DESTINATIONS.find((d) => norm(d.state) === norm(e.state)) || null;
};

/* ── discovery helpers ─────────────────────────────────────────────────────── */
export const currentMonth = () => new Date().getMonth() + 1;
export const inSeason = (d, m = currentMonth()) => asList(d.bestMonths).includes(m);

export const similarDestinations = (dest, limit = 8) => {
  const score = (d) => (d.stateSlug === dest.stateSlug ? 3 : 0) + (d.region === dest.region ? 1 : 0)
    + d.interests.filter((i) => dest.interests.includes(i)).length;
  return DESTINATIONS.filter((d) => d.slug !== dest.slug).map((d) => [d, score(d)])
    .sort((a, b) => b[1] - a[1]).slice(0, limit).map(([d]) => d);
};

export const similarAttractions = (att, limit = 6) => {
  const type = norm(att.type);
  const score = (a) => (norm(a.type) === type ? 3 : 0) + a.interests.filter((i) => att.interests.includes(i)).length
    + (a.state === att.state ? 1 : 0);
  return ATTRACTIONS.filter((a) => !(a.destSlug === att.destSlug && a.slug === att.slug))
    .map((a) => [a, score(a)]).filter(([, s]) => s >= 2).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([a]) => a);
};

/** Search across states, destinations and attractions (all local). */
export const searchAll = (q, limit = 8) => {
  const n = norm(q);
  if (n.length < 2) return [];
  const rank = (name) => (norm(name).startsWith(n) ? 0 : norm(name).split(' ').some((w) => w.startsWith(n)) ? 1 : 2);
  const hit = (text) => norm(text).includes(n);
  const states = STATES.filter((s) => hit(s.name) || hit(s.capital))
    .map((s) => ({ kind: 'State', title: s.name, sub: s.type === 'union territory' ? 'Union territory' : 'State', to: linkTo.state(s), r: rank(s.name), item: s }));
  const dests = DESTINATIONS.filter((d) => hit(d.name) || hit(d.tagline) || hit(d.state))
    .map((d) => ({ kind: 'Destination', title: d.name, sub: d.state, to: linkTo.dest(d), r: rank(d.name), item: d }));
  const atts = ATTRACTIONS.filter((a) => hit(a.name) || hit(a.type))
    .map((a) => ({ kind: a.type || 'Attraction', title: a.name, sub: `${a.destName}, ${a.state}`, to: linkTo.attraction(a), r: rank(a.name) + 0.5, item: a }));
  return [...states, ...dests, ...atts].sort((a, b) => a.r - b.r).slice(0, limit);
};

export const byInterest = (key) => ({
  destinations: DESTINATIONS.filter((d) => d.interests.includes(key)),
  attractions: ATTRACTIONS.filter((a) => a.interests.includes(key)),
});

/* ── saved places (this device only) ──────────────────────────────────────── */
const SAVED_KEY = 'nura:saved-places';
export const savedKeyOf = (item) => (item.destSlug ? `a:${item.destSlug}/${item.slug}` : `d:${item.slug}`);
export const loadSaved = () => {
  try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); } catch { return []; }
};
export const toggleSaved = (item) => {
  const key = savedKeyOf(item);
  const now = loadSaved();
  const next = now.includes(key) ? now.filter((k) => k !== key) : [key, ...now];
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  window.dispatchEvent(new Event('nura:saved'));
  return next;
};
export const resolveSaved = (key) => {
  if (key.startsWith('d:')) return getDestination(key.slice(2));
  const [dest, slug] = key.slice(2).split('/');
  return getAttraction(dest, slug);
};

export const counts = () => ({
  states: STATES.length, destinations: DESTINATIONS.length, attractions: ATTRACTIONS.length, experiences: EXPERIENCES.length,
});
