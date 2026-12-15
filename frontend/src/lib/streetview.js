/* Free street-level and satellite views, no API keys:
   - Google's public embeds (street view `output=svembed`, satellite `t=k`),
   - Photon (OSM) for search-as-you-type, Nominatim as the fallback geocoder,
   - Wikimedia Commons / Wikipedia geosearch for a 360° (or the best photo) near a point. */

export const QUICK_PLACES = [
  { name: 'Taj Mahal', region: 'Agra, Uttar Pradesh', lat: 27.1751, lng: 78.0421 },
  { name: 'Chandni Chowk', region: 'Delhi', lat: 28.6506, lng: 77.2303 },
  { name: 'Marine Drive', region: 'Mumbai, Maharashtra', lat: 18.9432, lng: 72.8231 },
  { name: 'Hampi', region: 'Karnataka', lat: 15.335, lng: 76.46 },
  { name: 'Fort Kochi', region: 'Kerala', lat: 9.9658, lng: 76.2422 },
];

export const ORBIT_PLACES = [
  'Taj Mahal, Agra', 'Amber Fort, Jaipur', 'Hampi, Karnataka', 'Golden Temple, Amritsar',
  'Dashashwamedh Ghat, Varanasi', 'Mehrangarh Fort, Jodhpur', 'Konark Sun Temple', 'Meenakshi Temple, Madurai',
  'Alleppey backwaters', 'Gateway of India, Mumbai', 'Nubra Valley, Ladakh', 'Sundarbans',
];

export const streetViewUrl = (lat, lng, heading = 0) =>
  `https://maps.google.com/maps?q=${lat},${lng}&layer=c&cbll=${lat},${lng}&cbp=12,${heading},0,0,0&output=svembed`;

export const satelliteUrl = (q, zoom = 17) =>
  `https://www.google.com/maps?q=${encodeURIComponent(q)}&t=k&z=${zoom}&ie=UTF8&iwloc=&output=embed`;

export const earthUrl = (q) => `https://earth.google.com/web/search/${encodeURIComponent(q)}`;

export const fmtCoords = (lat, lng) => {
  if (lat == null || lng == null) return '';
  const a = Math.abs(Number(lat)).toFixed(4); const b = Math.abs(Number(lng)).toFixed(4);
  return `${a}° ${lat >= 0 ? 'N' : 'S'} · ${b}° ${lng >= 0 ? 'E' : 'W'}`;
};

export const km = (a, b) => {
  const R = 6371; const r = (d) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat); const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const label = (p) => {
  const bits = [p.city || p.county, p.state].filter((x) => x && x !== p.name);
  return [...new Set(bits)].join(', ');
};

/** Search-as-you-type over OpenStreetMap (Photon), biased to India. */
export async function suggest(q, signal) {
  if (!q || q.trim().length < 2) return [];
  const url = `https://photon.komoot.io/api?q=${encodeURIComponent(q)}&limit=7&lang=en&lat=22.5&lon=79`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const j = await res.json();
  const seen = new Set();
  return (j.features || [])
    .map((f) => ({ name: f.properties.name || q, region: label(f.properties), country: f.properties.country,
      lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] }))
    .filter((p) => { const k = `${p.name}|${p.region}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (b.country === 'India') - (a.country === 'India'))
    .slice(0, 6);
}

/** Free-text place → coordinates (Photon first, Nominatim if Photon has nothing). */
export async function geocode(q) {
  const quick = QUICK_PLACES.find((p) => p.name.toLowerCase() === q.trim().toLowerCase());
  if (quick) return quick;
  try {
    const [first] = await suggest(q);
    if (first) return first;
  } catch { /* try Nominatim */ }
  const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=1&countrycodes=in&addressdetails=1`);
  const [hit] = res.ok ? await res.json() : [];
  if (!hit) return null;
  const a = hit.address || {};
  return { name: hit.name || q, region: [a.city || a.town || a.county, a.state].filter(Boolean).join(', '), lat: +hit.lat, lng: +hit.lon };
}

const strip = (html) => String(html || '').replace(/<[^>]+>/g, '').trim();

/* A Commons file near the point that is very likely a true equirectangular 360. */
async function commons360(lat, lng) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch'
    + `&ggscoord=${lat}|${lng}&ggsradius=10000&ggslimit=40&ggsnamespace=6`
    + '&prop=imageinfo|categories&iiprop=url|size|mime|extmetadata&iiurlwidth=4096&cllimit=30';
  const res = await fetch(url);
  if (!res.ok) return null;
  const pages = Object.values((await res.json()).query?.pages || {});
  let best = null;
  for (const p of pages) {
    const ii = p.imageinfo?.[0];
    if (!ii || !/jpe?g/i.test(ii.mime || '') || !ii.width) continue;
    const ratio = ii.width / ii.height;
    const cats = (p.categories || []).map((c) => c.title.toLowerCase()).join(' ');
    const text = `${p.title} ${strip(ii.extmetadata?.ImageDescription?.value)}`.toLowerCase();
    let score = 0;
    if (ratio >= 1.95 && ratio <= 2.05) score += 50; else continue; // a 360 sphere is exactly 2:1
    if (/equirectangular|360°? panoram|spherical|photosphere/.test(cats)) score += 40;
    if (/360|equirect|photosphere|spherical/.test(text)) score += 25;
    if (ii.width >= 6000) score += 10; else if (ii.width < 3000) score -= 20;
    if (score >= 70 && (!best || score > best.score)) {
      const artist = strip(ii.extmetadata?.Artist?.value) || 'Wikimedia Commons';
      const lic = strip(ii.extmetadata?.LicenseShortName?.value);
      best = { score, url: ii.url, preview: ii.thumburl, title: p.title.replace(/^File:|\.\w+$/g, ''),
        credit: `${artist}${lic ? ` — ${lic}` : ''} · Wikimedia Commons` };
    }
  }
  return best;
}

/* The lead photo of the nearest Wikipedia article (usually a flat photo). */
async function wikipediaPhoto(lat, lng) {
  const url = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch'
    + `&ggscoord=${lat}|${lng}&ggsradius=10000&ggslimit=10&prop=pageimages|coordinates&piprop=original|thumbnail&pithumbsize=1280&pilimit=10`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const pages = Object.values((await res.json()).query?.pages || {})
    .filter((p) => p.original?.width >= 1000)
    .sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  const p = pages[0];
  if (!p) return null;
  const pano = p.original.width / p.original.height >= 1.95;
  return { url: p.original.source, preview: p.thumbnail?.source, title: p.title, pano,
    credit: `“${p.title}” lead photo · Wikipedia` };
}

/**
 * The best immersive view near a point, as a scene the 360 viewer understands.
 * Order: a curated tour nearby (hand-verified 360s), a 360 on Commons, then the Wikipedia photo.
 */
export async function panoramaNear(place, tours = [], loadTour) {
  const here = { lat: place.lat, lng: place.lng };
  const near = tours
    .filter((t) => t.lat != null && t.lon != null)
    .map((t) => ({ t, d: km(here, { lat: t.lat, lng: t.lon }) }))
    .sort((a, b) => a.d - b.d)[0];
  if (near && near.d <= 4 && loadTour) {
    const scene = await loadTour(near.t.id).catch(() => null);
    if (scene) return { scene: { ...scene, autoplay: 16 }, source: 'Curated 360° tour' };
  }
  const base = { id: `near:${place.lat},${place.lng}`, name: place.name, state: place.region, lat: place.lat, lng: place.lng };
  const pano = await commons360(place.lat, place.lng).catch(() => null);
  if (pano) {
    return { source: 'Wikimedia Commons 360°', scene: { ...base, vantages: [{ label: pano.title, panorama_url: pano.url,
      preview_url: pano.preview, attribution: pano.credit, kind: '360' }] } };
  }
  const photo = await wikipediaPhoto(place.lat, place.lng).catch(() => null);
  if (photo) {
    return { source: 'Wikipedia', scene: { ...base, vantages: [{ label: photo.title, panorama_url: photo.url,
      preview_url: photo.preview, attribution: photo.credit, kind: photo.pano ? 'panorama' : 'photo' }] } };
  }
  return null;
}
