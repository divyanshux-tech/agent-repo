// Curated, verified photography of India (Unsplash CDN).
// Every ID below was checked to resolve and to actually depict the named place.
const u = (id, w = 1600) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;
// Wikimedia Commons file at a given width (Commons serves a sharp resized copy)
const commons = (file, w = 1600) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${w}`;

// Photo credits for images that need one (Commons licences require attribution)
export const CREDITS = {
  varanasiGhats: { text: 'Photo: Marcin Białek, CC BY-SA 3.0', href: 'https://commons.wikimedia.org/wiki/File:Varanasi_2010_ghats4.JPG' },
};

export const IMG = {
  tajReflection: (w) => u('1524492412937-b28074a5d7da', w),
  tajClassic:    (w) => u('1564507592333-c60657eea523', w),
  tajArch:       (w) => u('1548013146-72479768bada', w),
  hawaMahalNight:(w) => u('1545126178-862cdb469409', w),
  jaipurStreet:  (w) => u('1477587458883-47145ed94245', w),
  goldenTemple:  (w) => u('1514222134-b57cbb8ce073', w),
  goaBeach:      (w) => u('1512343879784-a960bf40e7f2', w),
  gatewayMumbai: (w) => u('1570168007204-dfb528c6958f', w),
  // 3008×2000 Quality Image of the ghats from the Ganga (Wikimedia Commons)
  varanasiGhats: (w) => commons('Varanasi_2010_ghats4.JPG', Math.min(w || 1600, 3008)),
  ladakhRoad:    (w) => u('1581793745862-99fde7fa73d2', w),
  indiaGate:     (w) => u('1587474260584-136574528ed5', w),
  keralaHouseboat:(w) => u('1602216056096-3b40cc0c9944', w),
  keralaBackwater:(w) => u('1593693397690-362cb9666fc2', w),
  keralaCanal:   (w) => u('1590050752117-238cb0fb12b1', w),
  dalLake:       (w) => u('1595815771614-ade9d652a65d', w),
  kashmirMeadow: (w) => u('1598091383021-15ddea10925d', w),
  shimla:        (w) => u('1597074866923-dc0589150358', w),
  himalaya:      (w) => u('1544735716-392fe2489ffa', w),
  himalayaSnow:  (w) => u('1626621341517-bbf3d9990a23', w),
  jaisalmer:     (w) => u('1599661046289-e31897846e41', w),
  kolkataTram:   (w) => u('1626198226928-617fc6c6203e', w),
  victoriaMemorial:(w) => u('1558431382-27e303142255', w),
  hotelRoom:     (w) => u('1609766857041-ed402ea8069a', w),
};

// Destinations used across landing page, auth showcase and empty states
export const DESTINATIONS = [
  { name: 'Agra',      state: 'Uttar Pradesh', tag: 'Wonder of the World', img: IMG.tajReflection, line: 'Sunrise at the Taj — the marble turns from rose to gold in twenty minutes.' },
  { name: 'Jaipur',    state: 'Rajasthan',     tag: 'The Pink City',       img: IMG.hawaMahalNight, line: '953 jharokhas on the Hawa Mahal, built so royal women could watch the street unseen.' },
  { name: 'Varanasi',  state: 'Uttar Pradesh', tag: 'Ghats & Ganga Aarti', img: IMG.varanasiGhats, credit: CREDITS.varanasiGhats, line: 'Take a boat at dawn — 84 ghats wake up one bell at a time.' },
  { name: 'Alleppey',  state: 'Kerala',        tag: 'Backwaters',          img: IMG.keralaHouseboat, line: 'Drift past paddy fields on a kettuvallam, lunch served on a banana leaf.' },
  { name: 'Leh',       state: 'Ladakh',        tag: 'High Himalaya',       img: IMG.ladakhRoad, line: 'Acclimatise for a day — then ride to Khardung La at 5,359 metres.' },
  { name: 'Amritsar',  state: 'Punjab',        tag: 'Golden Temple',       img: IMG.goldenTemple, line: 'The langar here feeds over 50,000 people a day — everyone sits together.' },
  { name: 'Goa',       state: 'Goa',           tag: 'Coast & Carnival',    img: IMG.goaBeach, line: 'South Goa for quiet coves, North for shacks that stay open past midnight.' },
  { name: 'Srinagar',  state: 'Kashmir',       tag: 'Dal Lake',            img: IMG.dalLake, line: 'Wake up on a houseboat as the floating flower market drifts by.' },
  { name: 'Jaisalmer', state: 'Rajasthan',     tag: 'The Golden Fort',     img: IMG.jaisalmer, line: 'A living fort — a quarter of the old city still lives inside its walls.' },
  { name: 'Kolkata',   state: 'West Bengal',   tag: 'City of Joy',         img: IMG.kolkataTram, line: 'Ride Asia’s oldest running electric tram, then chase it with mishti doi.' },
];
