// Safety & SOS helpers shared by /safety, the SOS modal (also opened by the chat + voice agents) and the
// floating SOS button. Everything here works without the backend except brief/reviews.
import { API_URL } from './api';
import { authHeaders } from './identity';

/* National numbers (verified public helplines; 112 reaches police, fire and ambulance). */
export const NATIONAL = [
  { n: '112', name: 'All emergencies', detail: 'Police, fire, ambulance. Works on any phone, even without a SIM balance.', hot: true },
  { n: '1363', name: 'Tourist helpline', detail: 'Ministry of Tourism, 24x7, 12 languages. Also 1800-11-1363.', hot: true },
  { n: '1091', name: 'Women in distress', detail: 'Police women’s helpline.', hot: true },
  { n: '108', name: 'Ambulance', detail: 'Free emergency ambulance in most states.', hot: true },
  { n: '181', name: 'Women helpline', detail: 'One-stop centre, 24x7.' },
  { n: '100', name: 'Police', detail: 'Police control room.' },
  { n: '101', name: 'Fire', detail: 'Fire brigade.' },
  { n: '139', name: 'Rail Madad', detail: 'Help on trains and at stations.' },
  { n: '1033', name: 'Highway emergency', detail: 'Accidents on national highways.' },
  { n: '1930', name: 'Cyber fraud', detail: 'Report UPI or online fraud within the hour.' },
  { n: '1098', name: 'Childline', detail: 'Children in need of help.' },
  { n: '1070', name: 'Disaster control', detail: 'Floods, landslides, state control rooms.' },
];

/* Embassy switchboards in New Delhi (from each embassy's own site). */
export const EMBASSIES = [
  { country: 'United States', phone: '011-2419-8000', url: 'https://in.usembassy.gov/' },
  { country: 'United Kingdom', phone: '011-2419-2100', url: 'https://www.gov.uk/world/organisations/british-high-commission-new-delhi' },
  { country: 'France', phone: '011-4319-6100', url: 'https://in.ambafrance.org/' },
  { country: 'Germany', phone: '011-4419-9199', url: 'https://india.diplo.de/' },
  { country: 'Japan', phone: '011-4610-4610', url: 'https://www.in.emb-japan.go.jp/' },
  { country: 'Australia', phone: '011-4139-9900', url: 'https://india.highcommission.gov.au/' },
  { country: 'Canada', phone: '011-4178-2000', url: 'https://www.international.gc.ca/country-pays/india-inde/new_delhi.aspx' },
];

/* ── trusted contacts (this device only) ── */
const CONTACTS_KEY = 'safar:trusted-contacts';
export const loadContacts = () => {
  try { return JSON.parse(localStorage.getItem(CONTACTS_KEY)) || []; } catch { return []; }
};
export const saveContacts = (list) => {
  try { localStorage.setItem(CONTACTS_KEY, JSON.stringify(list.slice(0, 5))); } catch { /* private mode */ }
};

/* Indian numbers → WhatsApp's international form: 98xxxxxxxx → 9198xxxxxxxx, 098… → 9198… */
export function normalisePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('0')) d = `91${d.slice(1)}`;
  if (d.length === 10) d = `91${d}`;
  return d;
}
export const whatsappUrl = (phone, text) => `https://api.whatsapp.com/send?${phone ? `phone=${normalisePhone(phone)}&` : ''}text=${encodeURIComponent(text)}`;
export const smsUrl = (phone, text) => `sms:${phone ? normalisePhone(phone).replace(/^91/, '+91') : ''}?body=${encodeURIComponent(text)}`;

/* ── where am I: quick coarse fix, then a precise one ── */
export function locate({ precise = true } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('Location isn’t available on this device.')); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      (e) => reject(new Error(e.code === 1 ? 'Allow location access to share where you are.' : 'Couldn’t get a GPS fix. Try near a window or outdoors.')),
      { enableHighAccuracy: precise, timeout: precise ? 15000 : 6000, maximumAge: precise ? 0 : 120000 },
    );
  });
}

export async function reverseGeocode(lat, lon) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=${lat}&lon=${lon}`, { headers: { 'Accept-Language': 'en' } });
    const j = await r.json();
    const a = j.address || {};
    return {
      label: j.display_name ? j.display_name.split(',').slice(0, 4).join(',') : '',
      town: a.city || a.town || a.village || a.suburb || a.county || '',
      state: a.state || '',
    };
  } catch { return { label: '', town: '', state: '' }; }
}

export async function battery() {
  try {
    if (!navigator.getBattery) return null;
    const b = await navigator.getBattery();
    return { level: Math.round(b.level * 100), charging: b.charging };
  } catch { return null; }
}

export const mapsLink = (lat, lon) => `https://maps.google.com/?q=${lat.toFixed(5)},${lon.toFixed(5)}`;

export function buildSOSMessage({ pos, address, batt, note, trip }) {
  const when = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  const lines = ['*SAFAR SOS: I need help*', ''];
  if (pos) {
    lines.push(`📍 Live location: ${pos.lat.toFixed(5)}, ${pos.lon.toFixed(5)} (±${pos.accuracy} m)`);
    if (address) lines.push(`🏠 Near: ${address}`);
    lines.push(`🗺️ ${mapsLink(pos.lat, pos.lon)}`);
  } else {
    lines.push('📍 Location: not available (GPS off)');
  }
  lines.push(`🕒 ${when} IST`);
  if (batt) lines.push(`🔋 Battery: ${batt.level}%${batt.charging ? ' (charging)' : ''}`);
  if (trip) lines.push(`🧳 Trip: ${trip}`);
  if (note) lines.push('', `📝 ${note}`);
  lines.push('', 'If you can’t reach me, call 112 (police, ambulance, fire) and share this location.', '— sent from Safar');
  return lines.join('\n');
}

/* ── siren: two-tone sawtooth via Web Audio ── */
let siren = null;
export function startSiren() {
  if (siren) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  gain.gain.value = 0.3;
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  let hi = true;
  const t = setInterval(() => { osc.frequency.setTargetAtTime(hi ? 980 : 650, ctx.currentTime, 0.04); hi = !hi; }, 300);
  siren = { ctx, osc, t };
}
export function stopSiren() {
  if (!siren) return;
  clearInterval(siren.t);
  try { siren.osc.stop(); siren.ctx.close(); } catch { /* already stopped */ }
  siren = null;
}
export const sirenOn = () => !!siren;

/* ── backend: local help + community reviews ── */
export async function safetyBrief({ place, lat, lon }) {
  const q = place ? `place=${encodeURIComponent(place)}` : `lat=${lat}&lon=${lon}`;
  const r = await fetch(`${API_URL}/api/v2/safety/brief?${q}`);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || 'Couldn’t load local safety details.');
  return r.json();
}
export async function safetyReviews({ place, state } = {}) {
  const qs = new URLSearchParams();
  if (place) qs.set('place', place);
  if (state) qs.set('state', state);
  const r = await fetch(`${API_URL}/api/v2/safety/reviews?${qs}`);
  if (!r.ok) throw new Error('Couldn’t load reviews.');
  return r.json();
}
export async function submitSafetyReview(review) {
  const r = await fetch(`${API_URL}/api/v2/safety/reviews`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(await authHeaders()) }, body: JSON.stringify(review),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.detail || 'Couldn’t save your review.');
  return j.review;
}

/* ── crowd estimate (heuristic, labelled as such on the page) ── */
// Fixed-date national holidays and long-weekend magnets; moving festivals are left out rather than guessed.
const HOLIDAYS = { '1-26': 'Republic Day', '8-15': 'Independence Day', '10-2': 'Gandhi Jayanti', '12-25': 'Christmas', '12-31': 'New Year’s Eve', '1-1': 'New Year' };
// Typical footfall at Indian sights by hour, 0-1 (gates ~6am, late-morning tour buses, lunch dip, evening peak).
const HOURLY = [0, 0, 0, 0, 0, 0.05, 0.15, 0.3, 0.45, 0.62, 0.8, 0.9, 0.82, 0.7, 0.68, 0.74, 0.86, 0.92, 0.78, 0.55, 0.35, 0.18, 0.06, 0];

export function crowdEstimate(date, { bestMonths = [], peakMonths = [] } = {}) {
  const m = date.getMonth() + 1;
  const dow = date.getDay();
  const holiday = HOLIDAYS[`${m}-${date.getDate()}`];
  let base = 0.45;
  const reasons = [];
  if (peakMonths.includes(m)) { base += 0.25; reasons.push('peak season'); } else if (bestMonths.includes(m)) { base += 0.12; reasons.push('in season'); } else if (bestMonths.length) { base -= 0.15; reasons.push('off season'); }
  if (dow === 0 || dow === 6) { base += 0.18; reasons.push('weekend'); }
  if (holiday) { base += 0.25; reasons.push(holiday); }
  if ([5, 6, 10, 12].includes(m)) { base += 0.06; reasons.push('school holidays'); }
  base = Math.max(0.1, Math.min(1, base));
  const hours = HOURLY.map((h) => Math.round(h * base * 100));
  // quietest 2-hour window between 6am and 7pm
  let best = 6;
  for (let h = 6; h <= 17; h += 1) if (hours[h] + hours[h + 1] < hours[best] + hours[best + 1]) best = h;
  const level = base > 0.75 ? 'Very busy' : base > 0.55 ? 'Busy' : base > 0.35 ? 'Moderate' : 'Quiet';
  return { level, score: Math.round(base * 100), hours, quiet: [best, best + 2], reasons, holiday };
}
export const hourLabel = (h) => `${((h + 11) % 12) + 1}${h < 12 ? 'am' : 'pm'}`;
