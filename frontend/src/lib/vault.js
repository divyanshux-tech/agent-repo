/**
 * Document vault: tickets, IDs, passports, bookings and bills, kept on this device only.
 *
 * Files are encrypted in the browser (AES-GCM, key derived from the user's passcode with
 * PBKDF2-SHA256) and stored in IndexedDB. Nothing is uploaded. The key lives in memory
 * while the vault is unlocked and is forgotten on reload or "Lock".
 *
 * Names and categories stay readable (not the files), so the voice guide can find
 * "my train ticket" and open the vault on it without knowing the passcode.
 */

const DB = 'nura-vault';
const DOCS = 'docs';
const META = 'meta';
const ITERATIONS = 250000;
export const MAX_BYTES = 15 * 1024 * 1024;

export const CATEGORIES = [
  { id: 'ticket', label: 'Tickets', words: ['ticket', 'train', 'flight', 'bus', 'boarding', 'pass', 'pnr', 'eticket', 'irctc', 'indigo', 'air'] },
  { id: 'id', label: 'ID cards', words: ['id', 'aadhaar', 'aadhar', 'pan', 'licence', 'license', 'dl', 'voter', 'identity'] },
  { id: 'passport', label: 'Passport & visa', words: ['passport', 'visa'] },
  { id: 'stay', label: 'Hotel bookings', words: ['hotel', 'stay', 'booking', 'reservation', 'homestay', 'hostel', 'airbnb', 'room'] },
  { id: 'bill', label: 'Bills & receipts', words: ['bill', 'receipt', 'invoice', 'payment', 'expense'] },
  { id: 'insurance', label: 'Insurance', words: ['insurance', 'policy', 'medical', 'health'] },
  { id: 'permit', label: 'Permits', words: ['permit', 'ilp', 'registration', 'yatra', 'pass'] },
  { id: 'other', label: 'Other', words: [] },
];

let key = null; // CryptoKey while unlocked
let dbPromise = null;

function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(DOCS)) d.createObjectStore(DOCS, { keyPath: 'id' });
        if (!d.objectStoreNames.contains(META)) d.createObjectStore(META, { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbPromise = null; reject(req.error); };
    });
  }
  return dbPromise;
}

async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    const req = fn(s);
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

const enc = new TextEncoder();
const CHECK = 'nura-vault-ok';

async function derive(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function seal(k, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes);
  return { iv, data };
}

/* ── lock ─────────────────────────────────────────────────────────────── */
export async function hasPasscode() {
  return Boolean(await tx(META, 'readonly', (s) => s.get('lock')));
}

export const isUnlocked = () => key !== null;
export const lock = () => { key = null; };

export async function setPasscode(pass) {
  if (!pass || pass.length < 4) throw new Error('Use at least 4 characters.');
  if (await hasPasscode()) throw new Error('A passcode is already set.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await derive(pass, salt);
  const check = await seal(k, enc.encode(CHECK));
  await tx(META, 'readwrite', (s) => s.put({ key: 'lock', salt, check }));
  key = k;
}

export async function unlock(pass) {
  const lockRow = await tx(META, 'readonly', (s) => s.get('lock'));
  if (!lockRow) return false;
  const k = await derive(pass, lockRow.salt);
  try {
    const out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: lockRow.check.iv }, k, lockRow.check.data);
    if (new TextDecoder().decode(out) !== CHECK) return false;
  } catch {
    return false; // wrong passcode
  }
  key = k;
  return true;
}

/** Forgotten passcode: the only way out is to wipe everything (files can't be decrypted without it). */
export async function wipe() {
  key = null;
  await tx(DOCS, 'readwrite', (s) => s.clear());
  await tx(META, 'readwrite', (s) => s.clear());
}

/* ── documents ────────────────────────────────────────────────────────── */
export function guessCategory(name) {
  const w = String(name || '').toLowerCase().split(/[^a-z0-9]+/);
  for (const c of CATEGORIES) if (c.words.some((x) => w.includes(x))) return c.id;
  return 'other';
}

export async function addFile(file, { name, category, trip } = {}) {
  if (!key) throw new Error('Unlock the vault first.');
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is larger than 15 MB.`);
  const { iv, data } = await seal(key, await file.arrayBuffer());
  const row = {
    id: crypto.randomUUID(),
    name: (name || file.name).slice(0, 120),
    file_name: file.name,
    category: category || guessCategory(file.name),
    trip: (trip || '').slice(0, 60),
    type: file.type || 'application/octet-stream',
    size: file.size,
    created: Date.now(),
    iv,
    data,
  };
  await tx(DOCS, 'readwrite', (s) => s.put(row));
  return strip(row);
}

const strip = ({ iv, data, ...meta }) => meta; // eslint-disable-line no-unused-vars

/** Everything except the file bytes; works while locked. Newest first. */
export async function listDocs() {
  const rows = (await tx(DOCS, 'readonly', (s) => s.getAll())) || [];
  return rows.map(strip).sort((a, b) => b.created - a.created);
}

export async function openBlob(id) {
  if (!key) throw new Error('Unlock the vault first.');
  const row = await tx(DOCS, 'readonly', (s) => s.get(id));
  if (!row) throw new Error('That document is gone.');
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv }, key, row.data);
  return new Blob([bytes], { type: row.type });
}

export async function removeDoc(id) {
  await tx(DOCS, 'readwrite', (s) => s.delete(id));
}

export async function renameDoc(id, patch) {
  const row = await tx(DOCS, 'readonly', (s) => s.get(id));
  if (!row) return;
  await tx(DOCS, 'readwrite', (s) => s.put({ ...row, ...patch }));
}

/** Best match for "my train ticket", "passport", "hotel booking Goa" by name, category and trip. */
export async function findDoc(query) {
  const q = String(query || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !['my', 'the', 'meri', 'mera', 'wala', 'wali', 'dikhao', 'show', 'open'].includes(w));
  const docs = await listDocs();
  let best = null;
  let bestScore = 0;
  for (const d of docs) {
    const cat = CATEGORIES.find((c) => c.id === d.category);
    const hay = `${d.name} ${d.file_name} ${d.trip} ${cat?.label || ''}`.toLowerCase();
    let score = 0;
    for (const w of q) {
      if (hay.includes(w)) score += 2;
      if (cat?.words.includes(w)) score += 1;
    }
    if (score > bestScore) { best = d; bestScore = score; }
  }
  return best;
}

export const vaultUrl = (id) => `/vault${id ? `?open=${encodeURIComponent(id)}` : ''}`;

/**
 * The agent's open_document: find it and open the vault on it in a new tab.
 * `show(url, name)` is called when the browser blocks the pop-up, so the page can offer a link instead
 * (a voice command is not a click, so some browsers block window.open).
 */
export async function openDocumentCommand({ query } = {}, show) {
  let docs;
  try {
    docs = await listDocs();
  } catch {
    return { unavailable: 'The vault could not be opened in this browser.' };
  }
  const open = (url, name) => {
    // not 'noopener': with it window.open always returns null and a blocked pop-up can't be detected
    const w = window.open(url, '_blank');
    if (w) w.opener = null;
    else show?.(url, name); // pop-up blocked: let the page offer a link instead
    return Boolean(w);
  };
  if (!docs.length) {
    open(vaultUrl(), 'Your document vault');
    return { unavailable: 'The vault is empty. I opened it so they can add their tickets and IDs.' };
  }
  const doc = await findDoc(query);
  if (!doc) {
    return { not_found: String(query || ''), have: docs.slice(0, 8).map((d) => d.name) };
  }
  const popped = open(vaultUrl(doc.id), doc.name);
  return { opened: doc.name, category: doc.category,
    note: popped ? 'Opened in a new tab; they enter their vault passcode to see it.' : 'A link to it is on screen; they tap it and enter their passcode.' };
}
