/**
 * Who the browser is, for the backend:
 *  - a random device id kept in localStorage (guests: counts the free trial, and lets their
 *    guest conversations move into the account after sign-in; never proof of identity)
 *  - the Clerk session token when signed in (AuthProvider registers how to get a fresh one)
 */
const DEVICE_KEY = 'nura.device';
let tokenGetter = null;

export function deviceId() {
  let id = null;
  try { id = localStorage.getItem(DEVICE_KEY); } catch { /* private mode */ }
  if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    id = (crypto.randomUUID && crypto.randomUUID()) || `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    try { localStorage.setItem(DEVICE_KEY, id); } catch { /* private mode */ }
  }
  return id;
}

export function setTokenGetter(fn) {
  tokenGetter = fn;
}

export async function authToken() {
  if (!tokenGetter) return null;
  try { return (await tokenGetter()) || null; } catch { return null; }
}

export async function authHeaders() {
  const headers = { 'X-Device-Id': deviceId() };
  const token = await authToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function newThreadId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // RFC 4122 v4 fallback for old browsers
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
}

/** Thrown when the free trial is used up: the page shows the login prompt. */
export class LoginRequiredError extends Error {
  constructor(message, kind) {
    super(message || 'Log in to keep going.');
    this.name = 'LoginRequiredError';
    this.kind = kind;
  }
}
