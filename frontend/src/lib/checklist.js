/* Trip checklist: a small rules engine for Indian trips, plus storage and export.
   Layers, most general first: every trip → trip type → the destination's terrain → season → who is going.
   A later layer can raise an item's priority or quantity, never lower it. */

export const CATEGORIES = [
  { id: 'documents', label: 'Documents' },
  { id: 'clothing', label: 'Clothing' },
  { id: 'toiletries', label: 'Toiletries' },
  { id: 'electronics', label: 'Electronics' },
  { id: 'health', label: 'Health & Medicine' },
  { id: 'money', label: 'Money' },
  { id: 'gear', label: 'Gear' },
  { id: 'food', label: 'Food & Snacks' },
  { id: 'misc', label: 'Miscellaneous' },
];

export const PRIORITY = {
  critical: { label: 'Critical', short: 'CRIT', rank: 3 },
  high: { label: 'High', short: 'HIGH', rank: 2 },
  normal: { label: 'Standard', short: 'STD', rank: 1 },
};
export const NEXT_PRIORITY = { normal: 'high', high: 'critical', critical: 'normal' };

export const TRIP_TYPES = [
  { id: 'trek', label: 'Trek / Mountains' },
  { id: 'beach', label: 'Beach / Islands' },
  { id: 'heritage', label: 'Heritage & Culture' },
  { id: 'pilgrimage', label: 'Pilgrimage / Yatra' },
  { id: 'business', label: 'Business' },
  { id: 'roadtrip', label: 'Road trip' },
  { id: 'wildlife', label: 'Wildlife safari' },
  { id: 'general', label: 'General travel' },
];

export const TEMPLATES = [
  { name: 'Winter run to Ladakh', dest: 'Leh, Ladakh', type: 'trek', days: 7, month: 0, blurb: 'High altitude, −15 °C nights, patchy network' },
  { name: 'Beach getaway', dest: 'Goa', type: 'beach', days: 4, month: 11, blurb: 'Sun, sea and scooters' },
  { name: 'Kedarnath yatra', dest: 'Kedarnath, Uttarakhand', type: 'pilgrimage', days: 5, month: 4, blurb: '16 km climb, registration needed' },
  { name: 'Rajasthan heritage loop', dest: 'Jaipur, Rajasthan', type: 'heritage', days: 6, month: 1, blurb: 'Forts, long walks, dry heat' },
  { name: 'Corbett safari', dest: 'Jim Corbett, Uttarakhand', type: 'wildlife', days: 3, month: 2, blurb: 'Dawn drives, muted colours' },
  { name: 'Monsoon in Kerala', dest: 'Munnar, Kerala', type: 'general', days: 5, month: 6, blurb: 'Rain every afternoon, leeches on trails' },
  { name: 'Mumbai work trip', dest: 'Mumbai', type: 'business', days: 2, month: 8, blurb: 'Meetings, local trains, humidity' },
  { name: 'Spiti road trip', dest: 'Spiti Valley, Himachal Pradesh', type: 'roadtrip', days: 8, month: 5, blurb: 'Long drives, no ATMs, high passes' },
];

/* the land at the destination, from its name (the server adds altitude from real elevation) */
const TRAITS = [
  [/ladakh|leh|spiti|kaza|zanskar|kedarnath|badrinath|hemkund|tawang|gurudongmar|north sikkim|lahaul|pangong|nubra|sela|chopta|tungnath|roopkund|kinnaur/i, ['altitude', 'cold', 'remote']],
  [/manali|shimla|darjeeling|gangtok|mussoorie|auli|gulmarg|srinagar|sikkim|himachal|uttarakhand|kashmir|munnar|ooty|kodaikanal|shillong/i, ['hills']],
  [/goa|andaman|havelock|neil|lakshadweep|gokarna|varkala|kovalam|pondicherry|puducherry|alibaug|diu|digha|puri|kerala|alleppey|kochi/i, ['coastal']],
  [/jaisalmer|bikaner|rann|kutch|thar|barmer|jodhpur/i, ['desert']],
  [/meghalaya|cherrapunji|mawsynram|coorg|wayanad|munnar|konkan|agumbe|mahabaleshwar/i, ['wet']],
  [/corbett|ranthambore|kaziranga|bandhavgarh|kanha|gir|sundarbans|pench|tadoba|periyar|nagarhole|bandipur|satpura/i, ['wildlife']],
  [/arunachal|nagaland|mizoram|manipur|meghalaya|tripura|lakshadweep|andaman|spiti|ladakh|zanskar/i, ['remote']],
];
export function traitsFor(dest = '') {
  const t = new Set();
  TRAITS.forEach(([rx, list]) => rx.test(dest) && list.forEach((x) => t.add(x)));
  return t;
}

export const seasonOf = (month) => (month == null ? null
  : [11, 0, 1].includes(month) ? 'winter' : [2, 3, 4].includes(month) ? 'summer' : [5, 6, 7, 8].includes(month) ? 'monsoon' : 'autumn');
export const SEASON_LABEL = { winter: 'Winter', summer: 'Summer', monsoon: 'Monsoon', autumn: 'Post-monsoon' };

/* item(name, category, grams each, priority, quantity, note, vault?) */
const I = (name, cat, g, pr = 'normal', qty = 1, note = '', vault = false) => ({ name, cat, g, pr, qty, note, vault });

export function generate(cfg) {
  const days = Math.max(1, Math.min(60, Number(cfg.days) || 4));
  const adults = Math.max(1, Number(cfg.adults) || 1);
  const kids = Math.max(0, Number(cfg.children) || 0);
  const people = adults + kids;
  const month = cfg.date ? new Date(cfg.date).getMonth() : cfg.month ?? null;
  const season = seasonOf(month);
  const tr = traitsFor(cfg.dest);
  if (cfg.altitude_m >= 2500) { tr.add('altitude'); tr.add('cold'); }
  else if (cfg.altitude_m >= 1200) tr.add('hills');
  const type = cfg.type || 'general';
  const perDay = (n, cap = 7) => Math.min(days, cap) * n;
  const out = new Map();
  const add = (it) => {
    // the same thing asked for by two rules ("Sunscreen SPF 30+" and "Reef-safe sunscreen SPF 50") is one item
    const n = it.name.toLowerCase();
    const k = /sunscreen/.test(n) ? 'sunscreen' : /sunglasses/.test(n) ? 'sunglasses' : /\b(hat|cap)\b/.test(n) && !/woollen/.test(n) ? 'hat'
      : /mosquito|insect repellent/.test(n) ? 'repellent' : /quick-dry clothing/.test(n) ? 'quickdry' : n;
    const prev = out.get(k);
    if (!prev) { out.set(k, { ...it }); return; }
    if (PRIORITY[it.pr].rank > PRIORITY[prev.pr].rank) prev.pr = it.pr;
    prev.qty = Math.max(prev.qty, it.qty);
    if (it.note && !prev.note) prev.note = it.note;
  };

  // 1. every Indian trip
  [
    I('Government photo ID (Aadhaar / Passport)', 'documents', 10, 'critical', 1, 'Original, on your person', true),
    I('Ticket / PNR printout', 'documents', 10, 'critical', 1, '', true),
    I('Hotel booking confirmation', 'documents', 10, 'high', 1, '', true),
    I('Photocopies of ID', 'documents', 10, 'high', 2, 'Hotels still ask for a physical copy', true),
    I('Passport-size photographs', 'documents', 5, 'normal', 4, 'Permits, SIM cards, entry registers', true),
    I('Travel insurance policy', 'documents', 10, 'normal', 1, '', true),
    I('Comfortable walking shoes', 'clothing', 800, 'high'),
    I('Innerwear', 'clothing', 60, 'high', perDay(people) , 'Per person'),
    I('T-shirts / kurtas', 'clothing', 180, 'high', Math.ceil(perDay(people) * 0.6), 'Per person'),
    I('Trousers / bottoms', 'clothing', 400, 'high', Math.max(2, Math.ceil(days / 3)) * people),
    I('Socks', 'clothing', 50, 'normal', perDay(people)),
    I('Sleepwear', 'clothing', 250, 'normal', people),
    I('Toothbrush & toothpaste', 'toiletries', 120, 'high'),
    I('Soap / body wash', 'toiletries', 150),
    I('Shampoo sachets', 'toiletries', 12, 'normal', Math.ceil(days / 2)),
    I('Deodorant', 'toiletries', 120),
    I('Hand sanitiser', 'toiletries', 80, 'high'),
    I('Wet wipes & tissue roll', 'toiletries', 180, 'high', 1, 'Highway washrooms rarely stock either'),
    I('Phone charger & cable', 'electronics', 100, 'critical'),
    I('Power bank (10,000 mAh+)', 'electronics', 250, 'high', 1, 'Carry in cabin bag, never checked-in'),
    I('Earphones', 'electronics', 40),
    I('Extension board / multi-plug', 'electronics', 220, 'normal', 1, 'Indian hotel rooms have one socket per wall'),
    I('Personal prescription medicine', 'health', 120, 'critical', 1, 'Carry the prescription too'),
    I('Paracetamol & basic painkillers', 'health', 30, 'high'),
    I('Anti-diarrhoeal & antacid', 'health', 40, 'high', 1, 'New water, new food'),
    I('ORS sachets', 'health', 20, 'high', Math.min(8, Math.ceil(days / 2) * people), 'Dehydration is the #1 trip-ruiner'),
    I('Band-aids & antiseptic cream', 'health', 90, 'high'),
    I('Cash in small notes (₹100 / ₹200)', 'money', 20, 'critical', 1, 'Autos, chai stalls and temples rarely take UPI'),
    I('Debit / credit card', 'money', 10, 'high'),
    I('UPI app set up with offline PIN', 'money', 0, 'high'),
    I('Reusable water bottle', 'gear', 200, 'high'),
    I('Day backpack', 'gear', 500, 'normal'),
    I('Lock for luggage', 'gear', 80, 'normal', 1, 'Trains and hostels'),
    I('Dry snacks for the journey', 'food', 300, 'normal', 1, 'Trains and ghats run late'),
    I('Offline maps downloaded', 'misc', 0, 'high'),
    I('Emergency contacts saved (112, 1363)', 'misc', 0, 'high'),
  ].forEach(add);

  // 2. trip type
  const byType = {
    trek: [I('Trekking shoes (broken in)', 'clothing', 1100, 'critical'), I('Trekking poles', 'gear', 500, 'high'), I('Headlamp + spare batteries', 'gear', 120, 'critical'),
      I('Rain cover for backpack', 'gear', 150, 'high'), I('Quick-dry clothing', 'clothing', 180, 'high', 2 * people), I('Energy bars & dry fruit', 'food', 400, 'high'),
      I('Blister plasters', 'health', 30, 'high'), I('Water purification tablets', 'health', 20, 'normal')],
    beach: [I('Swimwear', 'clothing', 180, 'high', 2 * people), I('Flip-flops', 'clothing', 250, 'high', people), I('Reef-safe sunscreen SPF 50', 'toiletries', 200, 'critical', 1, 'Reef-safe keeps the coral alive'),
      I('Sunglasses', 'misc', 40, 'high'), I('Hat / cap', 'clothing', 80, 'normal'), I('Waterproof phone pouch', 'electronics', 40), I('Quick-dry towel', 'toiletries', 200),
      I('Quick-dry clothing', 'clothing', 180, 'high', 2, 'Cotton never dries in coastal humidity'), I('After-sun / aloe gel', 'toiletries', 150)],
    heritage: [I('Scarf / stole to cover head and shoulders', 'clothing', 120, 'high', 1, 'Many temples, dargahs and gurudwaras ask'), I('Slip-on sandals', 'clothing', 300, 'normal', 1, 'Shoes come off at every shrine'),
      I('Hat / cap', 'clothing', 80, 'normal'), I('Sunscreen SPF 30+', 'toiletries', 150, 'high'), I('Student / senior ID for ticket discounts', 'documents', 10, 'normal', 1, '', true)],
    pilgrimage: [I('Yatra registration slip (QR)', 'documents', 10, 'critical', 1, 'Checked at several gates', true), I('Modest, full-length clothing', 'clothing', 300, 'high', 2 * people),
      I('Slip-on sandals', 'clothing', 300, 'high'), I('Poncho / raincoat', 'clothing', 300, 'high'), I('Small bag for prasad & offerings', 'misc', 30), I('Glucose / energy powder', 'food', 200, 'high')],
    business: [I('Formal outfit', 'clothing', 700, 'critical', Math.min(days, 4)), I('Formal shoes', 'clothing', 900, 'high'), I('Laptop & charger', 'electronics', 2200, 'critical'),
      I('Business cards', 'misc', 50, 'normal'), I('Company ID / visitor letter', 'documents', 10, 'high', 1, '', true), I('Presentation clicker / HDMI adapter', 'electronics', 80)],
    roadtrip: [I('Driving licence', 'documents', 10, 'critical', 1, '', true), I('Vehicle RC, insurance & PUC', 'documents', 20, 'critical', 1, 'Checked at state borders', true),
      I('FASTag recharged', 'money', 0, 'critical'), I('Car charger', 'electronics', 60, 'high'), I('Spare tyre & jack checked', 'gear', 0, 'high'),
      I('Car first-aid kit', 'health', 300, 'normal'), I('Neck pillow', 'misc', 300), I('Motion sickness tablets', 'health', 20, 'normal')],
    wildlife: [I('Safari booking & gate permit', 'documents', 10, 'critical', 1, 'Name must match your ID', true), I('Binoculars', 'gear', 500, 'high'),
      I('Muted-colour clothing (khaki, olive)', 'clothing', 250, 'high', 2 * people, 'Bright colours spook animals'), I('Dust mask / buff', 'gear', 40, 'high', people),
      I('Insect repellent', 'health', 120, 'high'), I('Camera with zoom lens', 'electronics', 900, 'normal')],
    general: [],
  };
  (byType[type] || []).forEach(add);

  // 3. destination terrain
  if (tr.has('altitude')) [
    I('Diamox (after doctor consult)', 'health', 20, 'critical', 1, 'Rest a full day on arrival anyway'), I('Thermal innerwear', 'clothing', 250, 'critical', 2 * people),
    I('Down jacket', 'clothing', 700, 'critical', people), I('Woollen cap & gloves', 'clothing', 150, 'critical', people), I('Lip balm with SPF', 'toiletries', 15, 'high'),
    I('Sunglasses (UV400)', 'misc', 40, 'critical', 1, 'Snow glare burns eyes'), I('Pulse oximeter', 'health', 60, 'normal'),
  ].forEach(add);
  else if (tr.has('cold') || tr.has('hills')) [I('Warm jacket', 'clothing', 600, season === 'winter' ? 'critical' : 'high', people), I('Light sweater / fleece', 'clothing', 350, 'high', people)].forEach(add);
  if (tr.has('cold') || (tr.has('hills') && season === 'winter')) [I('Cold cream / heavy moisturiser', 'toiletries', 120, 'high'), I('Woollen socks', 'clothing', 80, 'high', 3 * people)].forEach(add);
  if (tr.has('coastal')) [I('Sunscreen SPF 50', 'toiletries', 150, 'critical'), I('Anti-fungal powder', 'toiletries', 100, 'normal'), I('Mosquito repellent', 'health', 120, 'high')].forEach(add);
  if (tr.has('desert')) [I('Wide-brim hat', 'clothing', 120, 'critical'), I('Cotton scarf for dust', 'clothing', 100, 'high'), I('Electrolyte sachets', 'health', 20, 'high', 6), I('Moisturiser', 'toiletries', 100)].forEach(add);
  if (tr.has('wet')) [I('Leech socks', 'clothing', 80, 'high', people, 'Trails in the Western Ghats and Meghalaya'), I('Umbrella', 'gear', 350, 'high')].forEach(add);
  if (tr.has('wildlife')) add(I('Insect repellent', 'health', 120, 'high'));
  if (tr.has('remote')) [I('Extra cash (ATMs are scarce)', 'money', 20, 'critical'), I('Second power bank', 'electronics', 250, 'high'),
    I('BSNL / Jio SIM (works best there)', 'electronics', 5, 'high'), I('Inner Line Permit / entry permit', 'documents', 10, 'critical', 1, 'Check whether your route needs one', true)].forEach(add);

  // 4. season
  if (season === 'monsoon') [I('Rain jacket or poncho', 'clothing', 300, 'high'), I('Waterproof phone pouch', 'electronics', 40, 'high'), I('Zip-lock bags for documents', 'misc', 30, 'high', 5),
    I('Quick-dry towel', 'toiletries', 200, 'normal'), I('Mosquito repellent', 'health', 120, 'high')].forEach(add);
  if (season === 'summer') [I('Sunscreen SPF 30+', 'toiletries', 150, 'high'), I('Cap / hat', 'clothing', 80, 'high'), I('Cotton, loose clothing', 'clothing', 180, 'high', 2 * people), I('Electrolyte sachets', 'health', 20, 'high', 4)].forEach(add);
  if (season === 'winter' && !tr.has('coastal')) add(I('Light jacket for evenings', 'clothing', 450, 'normal', people));

  // 5. who is going
  if (kids) [I('Kids’ medicines (fever, ORS, rash cream)', 'health', 120, 'critical'), I('Kids’ snacks', 'food', 400, 'high'), I('Wet wipes (extra pack)', 'toiletries', 200, 'high'),
    I('Birth certificate / school ID for kids', 'documents', 10, 'high', kids, 'Asked at airports for infants', true), I('Small toy or book', 'misc', 200, 'normal', kids)].forEach(add);
  if (cfg.women) [I('Sanitary supplies', 'toiletries', 150, 'critical', 1, 'Remote stops rarely stock them'), I('Stole / dupatta', 'clothing', 120, 'high'),
    I('Personal safety alarm', 'misc', 50, 'high'), I('Share live location with a trusted contact', 'misc', 0, 'high')].forEach(add);
  if (days > 6) [I('Laundry soap / detergent sachets', 'toiletries', 60, 'normal', 3), I('Clothesline & pegs', 'gear', 80)].forEach(add);

  return [...out.values()].map((it, i) => ({ ...it, id: `i${i}-${Math.random().toString(36).slice(2, 7)}`, done: false }));
}

/* ── storage ── */
const KEY = 'safar:checklists';
export const loadTrips = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
export const saveTrips = (t) => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* storage full */ } };

export const grams = (items) => items.reduce((s, i) => s + (i.g || 0) * (i.qty || 1), 0);
export const kg = (g) => (g >= 1000 ? `${(g / 1000).toFixed(1)} kg` : `${Math.round(g)} g`);

export function whatsappText(trip) {
  const lines = [`🧳 *${trip.name}* — ${trip.dest}${trip.date ? ` · ${new Date(trip.date).toDateString().slice(4)}` : ''} · ${trip.days} days`, ''];
  for (const c of CATEGORIES) {
    const items = trip.items.filter((i) => i.cat === c.id);
    if (!items.length) continue;
    lines.push(`*${c.label}*`);
    items.forEach((i) => lines.push(`${i.done ? '✅' : '⬜'} ${i.name}${i.qty > 1 ? ` ×${i.qty}` : ''}${i.pr === 'critical' ? ' ❗' : ''}`));
    lines.push('');
  }
  lines.push('Made with Safar · Plan Through Us');
  return lines.join('\n');
}
