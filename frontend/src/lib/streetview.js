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

/* Score a Commons file as a true equirectangular 360 (a full sphere is exactly 2:1). */
function score360(p) {
  const ii = p.imageinfo?.[0];
  if (!ii || !/jpe?g/i.test(ii.mime || '') || !ii.width) return null;
  const ratio = ii.width / ii.height;
  if (ratio < 1.95 || ratio > 2.05 || ii.width < 3000) return null;
  const cats = (p.categories || []).map((c) => c.title.toLowerCase()).join(' ');
  const text = `${p.title} ${strip(ii.extmetadata?.ImageDescription?.value)}`.toLowerCase();
  let score = 50;
  if (/equirectangular|360°? panoram|spherical|photosphere|mapillary/.test(cats)) score += 40;
  if (/360|equirect|photosphere|spherical|mapillary/.test(text)) score += 25;
  if (ii.width >= 6000) score += 10;
  const artist = strip(ii.extmetadata?.Artist?.value) || 'Wikimedia Commons';
  const lic = strip(ii.extmetadata?.LicenseShortName?.value);
  // the 4096px rendition: big enough to look sharp, small enough for every phone's WebGL texture limit
  return { score, url: ii.thumburl || ii.url, preview: ii.thumburl, title: p.title.replace(/^File:|\.\w+$/g, ''),
    credit: `${artist}${lic ? ` — ${lic}` : ''} · Wikimedia Commons` };
}

const COMMONS = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*'
  + '&prop=imageinfo|categories&iiprop=url|size|mime|extmetadata&iiurlwidth=4096&cllimit=max';

const best360 = (pages, min) => pages.map(score360).filter((x) => x && x.score >= min).sort((a, b) => b.score - a.score)[0] || null;

/* A 2:1 sphere photographed near the point. */
async function commons360(lat, lng) {
  const res = await fetch(`${COMMONS}&generator=geosearch&ggscoord=${lat}|${lng}&ggsradius=10000&ggslimit=100&ggsnamespace=6`);
  if (!res.ok) return null;
  return best360(Object.values((await res.json()).query?.pages || {}), 50);
}

/* A 2:1 sphere whose title or description names the place ("Chandni Chowk 360", Mapillary captures…). */
async function commons360ByName(name) {
  if (!name) return null;
  for (const q of [`"${name}" 360`, `"${name}" equirectangular`, `"${name}" panorama`]) {
    const res = await fetch(`${COMMONS}&generator=search&gsrnamespace=6&gsrlimit=30&gsrsearch=${encodeURIComponent(q)}`).catch(() => null);
    if (!res?.ok) continue;
    const hit = best360(Object.values((await res.json()).query?.pages || {}), 50);
    if (hit) return hit;
  }
  return null;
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
 * The best draggable 360 near a point, as a scene the 360 viewer understands. Order:
 * a curated tour right there → a Commons sphere nearby → a Commons sphere named after the place →
 * the nearest curated tour within 60 km → only then the (flat) lead photo of the nearest Wikipedia article.
 */
export async function panoramaNear(place, tours = [], loadTour) {
  const here = { lat: place.lat, lng: place.lng };
  const ranked = tours
    .filter((t) => t.lat != null && t.lon != null)
    .map((t) => ({ t, d: km(here, { lat: t.lat, lng: t.lon }) }))
    .sort((a, b) => a.d - b.d);
  const tour = async (n, note) => {
    const scene = n && loadTour ? await loadTour(n.t.id).catch(() => null) : null;
    return scene ? { scene: { ...scene, autoplay: 16 }, source: note } : null;
  };
  if (ranked[0]?.d <= 4) { const hit = await tour(ranked[0], 'Curated 360° tour'); if (hit) return hit; }

  const base = { id: `near:${place.lat},${place.lng}`, name: place.name, state: place.region, lat: place.lat, lng: place.lng };
  const sphere = (pano) => ({ source: 'Wikimedia Commons 360°', scene: { ...base, vantages: [{ label: pano.title,
    panorama_url: pano.url, preview_url: pano.preview, attribution: pano.credit, kind: '360' }] } });
  const pano = (await commons360(place.lat, place.lng).catch(() => null))
    || (await commons360ByName(place.name).catch(() => null));
  if (pano) return sphere(pano);

  if (ranked[0]?.d <= 60) {
    const hit = await tour(ranked[0], `Nearest 360° tour · ${ranked[0].t.name}, ${Math.round(ranked[0].d)} km away`);
    if (hit) return hit;
  }
  const photo = await wikipediaPhoto(place.lat, place.lng).catch(() => null);
  if (photo) {
    return { source: 'Wikipedia photo (no 360° here yet)', scene: { ...base, vantages: [{ label: photo.title, panorama_url: photo.url,
      preview_url: photo.preview, attribution: photo.credit, kind: photo.pano ? 'panorama' : 'photo' }] } };
  }
  return null;
}
