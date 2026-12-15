// Hidden gems shared by travellers: /api/v2/gems (backend/services/gems_service.py).
// The same list feeds /hidden-gems, destination pages and the chat + voice agents.
import { API_URL } from './api';
import { authHeaders } from './identity';

export const CATEGORIES = [
  ['valley', 'Valley'], ['mountain', 'Mountain'], ['lake', 'Lake'], ['river', 'River'], ['waterfall', 'Waterfall'],
  ['beach', 'Beach'], ['island', 'Island'], ['forest', 'Forest'], ['nature', 'Nature'], ['village', 'Village'], ['heritage', 'Heritage'],
  ['temple', 'Temple'], ['trek', 'Trek'], ['canyon', 'Canyon'], ['cave', 'Cave'], ['wildlife', 'Wildlife'],
  ['food', 'Food'], ['other', 'Other'],
];
export const categoryLabel = (k) => (CATEGORIES.find(([key]) => key === k) || [k, 'Place'])[1];

export const STANDARD_LABELS = {
  solo_women: { label: 'Solo women', good: 'Comfortable', ok_with_care: 'Okay, with care', avoid: 'Not advised' },
  after_dark: { label: 'After dark', fine: 'Fine to be out', stay_in: 'Be back before dark' },
  network: { label: 'Mobile network', good: 'Good', patchy: 'Patchy', none: 'None' },
  road: { label: 'Last stretch', paved: 'Paved road', rough: 'Rough road', trek: 'On foot only' },
};
export const levelTone = (key, value) => {
  const good = { solo_women: 'good', after_dark: 'fine', network: 'good', road: 'paved' }[key];
  const bad = { solo_women: 'avoid', network: 'none', road: 'trek' }[key];
  return value === good ? 'good' : value === bad ? 'bad' : 'mid';
};

/** Photo URLs are absolute (Supabase Storage) or relative to the API (local dev uploads). */
export const photoUrl = (u) => (u && u.startsWith('/') ? `${API_URL}${u}` : u);

const memo = new Map();
async function get(path, params = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '')).toString();
  const url = `${API_URL}/api/v2/gems${path}${qs ? `?${qs}` : ''}`;
  if (memo.has(url)) return memo.get(url);
  const p = fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  memo.set(url, p);
  const out = await p;
  if (!out) memo.delete(url);
  return out;
}
const clearMemo = () => memo.clear();

export const listGems = (params) => get('', params);
export const getGem = (slug) => get(`/${encodeURIComponent(slug)}`);
export const gemsNear = (lat, lon, radiusKm = 150, limit = 8) => get('', { lat, lon, radius_km: radiusKm, limit });

export async function submitGem(details, files) {
  const form = new FormData();
  form.append('data', JSON.stringify(details));
  files.forEach((f, i) => form.append('photos', f, f.name || `photo-${i + 1}.jpg`));
  const r = await fetch(`${API_URL}/api/v2/gems`, { method: 'POST', body: form, headers: await authHeaders() });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'Could not share the place. Please try again.');
  clearMemo();
  return body.gem;
}

export const markHelpful = (slug) => fetch(`${API_URL}/api/v2/gems/${encodeURIComponent(slug)}/helpful`, { method: 'POST' })
  .then((r) => r.json()).catch(() => null);
export const reportGem = (slug) => fetch(`${API_URL}/api/v2/gems/${encodeURIComponent(slug)}/report`, { method: 'POST' })
  .then((r) => r.json()).catch(() => null);

/** Shrink a phone photo to ≤1600 px JPEG before upload (keeps uploads small on mobile data). */
export async function compressImage(file, max = 1600, quality = 0.84) {
  if (!file.type.startsWith('image/')) throw new Error('Please choose image files.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error(`Couldn't read ${file.name}. Try a JPEG or PNG.`));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
    if (!blob) throw new Error(`Couldn't process ${file.name}.`);
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(url);
  }
}
