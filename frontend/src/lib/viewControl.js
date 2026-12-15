/**
 * The line between the voice guide and whichever immersive view is open.
 *
 * Moving the view is a request with a reply: the server sends a view_command,
 * the open viewer carries it out and says what really happened (which view is
 * showing now, which others exist, whether a flat photo hit its edge). That
 * reply is what Safar speaks from, so she never claims a move that didn't happen.
 *
 * The same entry point serves the chat page, which forwards SWITCH_VIEW /
 * CONTROL_VIEW results to the open overlay.
 */

let controller = null;
const handlers = new Map(); // tool → fn, for page actions that are not the viewer (e.g. the PDF)

/** The open viewer registers itself; the returned function unregisters only if still current. */
export function registerViewer(fn) {
  controller = fn;
  return () => {
    if (controller === fn) controller = null;
  };
}

/** Any other part of the page can answer one tool (e.g. the itinerary sheet answers export_itinerary_pdf). */
export function registerHandler(tool, fn) {
  handlers.set(tool, fn);
  return () => {
    if (handlers.get(tool) === fn) handlers.delete(tool);
  };
}

const VIEW_TOOLS = new Set(['switch_view', 'control_view', 'look_around', 'walk_to']);
const NOTHING_OPEN = {
  export_itinerary_pdf: 'No itinerary is open on screen yet. Make one first.',
  open_document: 'The document vault is not available on this page.',
};

/** Ask the page to act. Returns a plain object, or a promise of one. */
export function commandView(tool, args = {}) {
  const fn = handlers.get(tool) || (VIEW_TOOLS.has(tool) ? controller : null);
  if (!fn) return { unavailable: NOTHING_OPEN[tool] || 'No immersive view is open on screen right now.' };
  const fallback = { unavailable: 'The screen could not do that just then.' };
  try {
    const out = fn(tool, args);
    if (out && typeof out.then === 'function') return out.then((r) => r || fallback, () => fallback);
    return out || { unavailable: 'The viewer did not answer.' };
  } catch {
    return fallback;
  }
}

/* ── which view was meant ─────────────────────────────────────────────── */

const ORDINALS = {
  first: 0, '1st': 0, pehla: 0, pehli: 0, pahla: 0,
  second: 1, '2nd': 1, doosra: 1, dusra: 1, doosri: 1, dusri: 1,
  third: 2, '3rd': 2, teesra: 2, tisra: 2, teesri: 2,
  fourth: 3, '4th': 3, chautha: 3, chauthi: 3,
  fifth: 4, '5th': 4, paanchva: 4, panchva: 4,
  sixth: 5, '6th': 5, seventh: 6, '7th': 6, eighth: 7, '8th': 7, ninth: 8, '9th': 8, tenth: 9, '10th': 9,
};
const NEXT = new Set(['next', 'another', 'other', 'different', 'forward', 'ahead', 'agla', 'agli', 'aage', 'dusra', 'doosra']);
const PREV = new Set(['previous', 'prev', 'back', 'before', 'earlier', 'pichla', 'pichli', 'peeche', 'wapas']);
const LAST = new Set(['last', 'final', 'aakhri', 'akhri']);
const DIRECTIONAL = new Set([...NEXT, ...PREV, ...LAST, ...Object.keys(ORDINALS)]);
const STOP = new Set([
  'the', 'a', 'an', 'of', 'to', 'at', 'in', 'on', 'from', 'for', 'with', 'and', 'or', 'is', 'it', 'that', 'this',
  'there', 'here', 'one', 'view', 'views', 'spot', 'angle', 'point', 'place', 'number', 'please', 'show', 'me',
  'take', 'go', 'move', 'switch', 'change', 'see', 'look', 'let', 'now', 'want', 'wala', 'wali', 'wale', 'dikhao',
  'dikha', 'do', 'ko', 'se', 'pe', 'par', 'mein', 'me', 'chalo', 'ab', 'jagah', 'side',
]);

const words = (t) => String(t || '').toLowerCase().replace(/[—–-]/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
const stem = (w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
const same = (a, b) => {
  const x = stem(a);
  const y = stem(b);
  return x === y || (x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x)));
};

/**
 * Resolve a free-text request against the open view's labels.
 * Order: a view named in the request → a bare number → next/previous/ordinal.
 */
export function resolveView(request, labels, current = 0) {
  const n = labels.length;
  if (!n) return { index: null };
  const q = words(request);
  const content = q.filter((w) => !STOP.has(w) && !DIRECTIONAL.has(w));
  const onlyNumbers = content.length > 0 && content.every((w) => /^\d+$/.test(w));

  if (content.length && !onlyNumbers) {
    let best = -1;
    let bestScore = 0;
    labels.forEach((label, i) => {
      const lw = words(label);
      let score = 0;
      for (const w of content) if (lw.some((x) => same(x, w))) score += 1;
      if (score > bestScore) { best = i; bestScore = score; }
    });
    if (best >= 0) return { index: best, by: 'name' };
  }
  if (onlyNumbers) {
    const i = Number(content[0]) - 1;
    return i >= 0 && i < n ? { index: i, by: 'position' } : { index: null };
  }
  for (const w of q) if (w in ORDINALS && !NEXT.has(w)) return ORDINALS[w] < n ? { index: ORDINALS[w], by: 'ordinal' } : { index: null };
  if (q.some((w) => NEXT.has(w))) return { index: (current + 1) % n, by: 'next' };
  if (q.some((w) => PREV.has(w))) return { index: (current - 1 + n) % n, by: 'previous' };
  if (q.some((w) => LAST.has(w))) return { index: n - 1, by: 'last' };
  return { index: null };
}
