import { authHeaders, LoginRequiredError } from './identity';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

async function failure(res, kind) {
  let body = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  if (res.status === 401 && body?.error === 'login_required') throw new LoginRequiredError(body.message, body.kind || kind);
  throw new Error(body?.detail || body?.message || `Request failed (${res.status})`);
}

async function call(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()), ...(options.headers || {}) },
  });
  if (!res.ok) await failure(res);
  return res.json();
}

/* ── history: the caller's chat and voice threads ───────────────────────── */
export const listThreads = () => call('/api/v2/agent/threads');
export const getThread = (id) => call(`/api/v2/agent/threads/${id}`);
export const renameThread = (id, title) => call(`/api/v2/agent/threads/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) });
export const deleteThread = (id) => call(`/api/v2/agent/threads/${id}`, { method: 'DELETE' });
export const claimGuestThreads = () => call('/api/v2/agent/threads/claim', { method: 'POST' });

export const LIVE_WS_URL = (() => {
  const explicit = import.meta.env.VITE_WS_URL;
  const base = explicit || API_URL.replace(/^http/, 'ws');
  return `${base.replace(/\/$/, '')}/api/v2/agent/live`;
})();

/**
 * Stream a chat turn into a thread. Calls onEvent for every NDJSON event from the agent:
 * thread (id, title, signed_in, free), tool_step, tool_result, message, error.
 * Throws LoginRequiredError when a guest has used the free chats.
 */
export async function streamChat(messages, onEvent, signal, threadId) {
  const res = await fetch(`${API_URL}/api/v2/agent/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ messages, thread_id: threadId || undefined }),
    signal,
  });
  if (!res.ok) await failure(res, 'chat');
  if (!res.body) throw new Error('Agent unavailable');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) {
        try { onEvent(JSON.parse(line)); } catch { /* partial line */ }
      }
    }
  }
  if (buffer.trim()) {
    try { onEvent(JSON.parse(buffer)); } catch { /* ignore */ }
  }
}

export async function runTool(name, args) {
  const res = await fetch(`${API_URL}/api/v2/guide/tools/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args || {}),
  });
  if (!res.ok) throw new Error(`Tool ${name} failed (${res.status})`);
  return res.json();
}
