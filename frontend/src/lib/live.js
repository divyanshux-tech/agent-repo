// Live facts, photos, ratings, reviews and bookable experiences for the Things-to-do pages.
// Backed by /api/v2/live: open data (Wikipedia, Wikidata, Commons, OpenStreetMap; always on),
// Tripadvisor via RapidAPI and Viator (optional). Failures resolve to null and the UI hides itself.
import { API_URL } from './api';

const memo = new Map();

async function get(path, params) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '')).toString();
  const url = `${API_URL}/api/v2/live${path}${qs ? `?${qs}` : ''}`;
  if (memo.has(url)) return memo.get(url);
  const p = fetch(url)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  memo.set(url, p);
  const out = await p;
  if (!out) memo.delete(url); // retry later on failure
  return out;
}

export const livePlace = ({ name, city, state, wiki }) => get('/place', { name, city, state, wiki });
export const liveExperiences = ({ city, state, q, limit = 8, sort }) => get('/experiences', { city, state, q, limit, sort });
export const livePopular = (city, limit = 10) => get('/popular', { city, limit });
