import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, BedDouble, CreditCard, Download, Eye, File, FileCheck, Globe, KeyRound, Lock, Pencil, Receipt,
  ShieldCheck, Ticket, Trash2, Upload, X,
} from 'lucide-react';
import {
  CATEGORIES, MAX_BYTES, addFile, guessCategory, hasPasscode, isUnlocked, listDocs, lock, openBlob,
  removeDoc, renameDoc, setPasscode, unlock, wipe,
} from '../lib/vault';
import { cn } from '../utils/cn';

const ICONS = { ticket: Ticket, id: CreditCard, passport: Globe, stay: BedDouble, bill: Receipt, insurance: ShieldCheck, permit: FileCheck, other: File };
const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const field = 'w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-[14px] text-white placeholder:text-white/30 focus:border-brass-400/50 focus:outline-none';

/* ── lock screen ─────────────────────────────────────────────────────────── */
function LockScreen({ fresh, onOpen }) {
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [reset, setReset] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (fresh && pass !== again) { setErr("The passcodes don't match."); return; }
    setBusy(true);
    try {
      if (fresh) { await setPasscode(pass); onOpen(); }
      else if (await unlock(pass)) onOpen();
      else setErr('Wrong passcode.');
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto mt-16 max-w-sm px-6">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-brass-400/10 text-brass-400"><Lock className="h-5 w-5" /></span>
      <h1 className="mt-4 text-center text-[22px] font-medium">{fresh ? 'Set up your vault' : 'Unlock your vault'}</h1>
      <p className="mt-1.5 text-center text-[13px] leading-relaxed text-white/50">
        {fresh
          ? 'Keep tickets, IDs, bookings and bills in one place. Files are encrypted with your passcode and stay on this device — nothing is uploaded.'
          : 'Enter your vault passcode.'}
      </p>
      <form onSubmit={submit} className="mt-6 space-y-2.5">
        <input type="password" autoFocus value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Passcode (4+ characters)" className={field} />
        {fresh && <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} placeholder="Passcode again" className={field} />}
        {err && <p className="text-[12.5px] text-rani-400">{err}</p>}
        <button disabled={busy || pass.length < 4} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brass-400 py-2.5 text-[14px] font-medium text-forest-950 disabled:opacity-50">
          <KeyRound className="h-4 w-4" /> {busy ? 'Working…' : fresh ? 'Create vault' : 'Unlock'}
        </button>
      </form>
      {fresh && <p className="mt-3 text-center text-[11.5px] text-white/35">There's no way to recover a forgotten passcode — that's what keeps it private.</p>}
      {!fresh && (
        reset ? (
          <div className="mt-6 rounded-xl border border-rani-400/30 bg-rani-500/10 p-3 text-[12.5px] text-white/70">
            Forgot it? The files can't be opened without it. You can erase the vault and start again.
            <div className="mt-2 flex gap-2">
              <button onClick={async () => { await wipe(); window.location.reload(); }} className="rounded-lg bg-rani-500/80 px-3 py-1.5 text-white">Erase everything</button>
              <button onClick={() => setReset(false)} className="rounded-lg px-3 py-1.5 text-white/60">Cancel</button>
            </div>
          </div>
        ) : (
          <button onClick={() => setReset(true)} className="mx-auto mt-5 block text-[12px] text-white/40 hover:text-white/70">Forgot passcode?</button>
        )
      )}
    </div>
  );
}

/* ── viewer ──────────────────────────────────────────────────────────────── */
function Viewer({ doc, onClose }) {
  const [url, setUrl] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let u = null;
    openBlob(doc.id).then((b) => { u = URL.createObjectURL(b); setUrl(u); }).catch((e) => setErr(e.message));
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [doc.id]);
  const isImage = doc.type.startsWith('image/');
  const isPdf = doc.type === 'application/pdf';
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-forest-950/95 backdrop-blur">
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-[14px] font-medium">{doc.name}</div>
          <div className="text-[11.5px] text-white/40">{CATEGORIES.find((c) => c.id === doc.category)?.label} · {size(doc.size)}</div>
        </div>
        <div className="flex shrink-0 gap-1.5">
          {url && <a href={url} download={doc.file_name} className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-[12px] text-white/75 hover:bg-white/[0.06]"><Download className="h-3.5 w-3.5" /> Save</a>}
          <button onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full text-white/60 hover:bg-white/[0.06]"><X className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        {err && <p className="text-[13px] text-rani-400">{err}</p>}
        {url && isImage && <img src={url} alt={doc.name} className="max-h-full max-w-full rounded-lg object-contain" />}
        {url && isPdf && <iframe title={doc.name} src={url} className="h-full w-full max-w-4xl rounded-lg bg-white" />}
        {url && !isImage && !isPdf && <a href={url} download={doc.file_name} className="rounded-full bg-brass-400 px-4 py-2 text-[13px] font-medium text-forest-950">Download to open</a>}
      </div>
    </div>
  );
}

/* ── page ────────────────────────────────────────────────────────────────── */
export default function VaultPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [ready, setReady] = useState(null); // null loading | 'fresh' | 'locked' | 'open'
  const [docs, setDocs] = useState([]);
  const [filter, setFilter] = useState('all');
  const [viewing, setViewing] = useState(null);
  const [category, setCategory] = useState('auto');
  const [trip, setTrip] = useState('');
  const [msg, setMsg] = useState('');
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);

  const refresh = useCallback(async () => setDocs(await listDocs()), []);

  useEffect(() => {
    (async () => {
      if (!('indexedDB' in window) || !window.crypto?.subtle) { setReady('unsupported'); return; }
      setReady(isUnlocked() ? 'open' : (await hasPasscode()) ? 'locked' : 'fresh');
    })();
  }, []);

  useEffect(() => {
    if (ready !== 'open') return;
    refresh().then(() => {
      const want = params.get('open');
      if (want) listDocs().then((all) => { const d = all.find((x) => x.id === want); if (d) setViewing(d); });
    });
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async (files) => {
    setMsg('');
    const list = [...(files || [])];
    let ok = 0;
    for (const f of list) {
      try {
        await addFile(f, { category: category === 'auto' ? guessCategory(f.name) : category, trip });
        ok += 1;
      } catch (e) {
        setMsg(e.message);
      }
    }
    if (ok) setMsg(`Saved ${ok} file${ok > 1 ? 's' : ''}, encrypted on this device.`);
    refresh();
  };

  const closeViewer = () => {
    setViewing(null);
    if (params.get('open')) setParams({}, { replace: true });
  };

  const shown = docs.filter((d) => filter === 'all' || d.category === filter);
  const counts = docs.reduce((m, d) => ({ ...m, [d.category]: (m[d.category] || 0) + 1 }), {});

  return (
    <div className="min-h-[100dvh] bg-forest-950 text-white">
      <header className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3.5 sm:px-6">
        <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/voice'))} className="flex items-center gap-2 text-[13px] text-white/65 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="flex items-center gap-2 text-[14px] font-medium"><Lock className="h-4 w-4 text-brass-400" /> Document vault</div>
        {ready === 'open'
          ? <button onClick={() => { lock(); setReady('locked'); setDocs([]); }} className="rounded-full border border-white/10 px-3 py-1.5 text-[12px] text-white/70 hover:bg-white/[0.06]">Lock</button>
          : <span className="w-14" />}
      </header>

      {ready === 'unsupported' && <p className="mt-16 text-center text-[13px] text-white/55">This browser can't keep an encrypted vault. Try Chrome, Edge, Firefox or Safari.</p>}
      {(ready === 'fresh' || ready === 'locked') && <LockScreen fresh={ready === 'fresh'} onOpen={() => setReady('open')} />}

      {ready === 'open' && (
        <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
          {/* add */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
            className={cn('rounded-2xl border border-dashed p-5 transition-colors', drag ? 'border-brass-400/60 bg-brass-400/[0.06]' : 'border-white/10 bg-white/[0.02]')}>
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={() => inputRef.current?.click()} className="flex items-center gap-2 rounded-xl bg-brass-400 px-4 py-2.5 text-[13.5px] font-medium text-forest-950">
                <Upload className="h-4 w-4" /> Add documents
              </button>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border border-white/10 bg-forest-900 px-3 py-2.5 text-[13px] text-white/80">
                <option value="auto">Type: guess from name</option>
                {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <input value={trip} onChange={(e) => setTrip(e.target.value)} placeholder="Trip (optional), e.g. Goa Dec" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[13px] text-white placeholder:text-white/30 focus:outline-none" />
              <input ref={inputRef} type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
            </div>
            <p className="mt-2.5 text-[11.5px] text-white/40">Photos or PDFs up to {MAX_BYTES / 1048576} MB each — or drop them here. Tickets, Aadhaar, passport, hotel bookings, bills, insurance, permits.</p>
            {msg && <p className="mt-1.5 text-[12px] text-brass-200">{msg}</p>}
          </div>

          {/* filter */}
          <div className="mt-5 flex flex-wrap gap-1.5">
            {[{ id: 'all', label: 'All' }, ...CATEGORIES].filter((c) => c.id === 'all' || counts[c.id]).map((c) => (
              <button key={c.id} onClick={() => setFilter(c.id)}
                className={cn('rounded-full border px-3 py-1.5 text-[12px]', filter === c.id ? 'border-brass-400/40 bg-brass-400/10 text-brass-200' : 'border-white/10 text-white/60 hover:bg-white/[0.04]')}>
                {c.label} {c.id === 'all' ? docs.length : counts[c.id]}
              </button>
            ))}
          </div>

          {/* list */}
          {!docs.length && <p className="mt-10 text-center text-[13px] text-white/45">Nothing here yet. Add your tickets and IDs, then just ask Safar “meri ticket dikhao”.</p>}
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((d) => {
              const Icon = ICONS[d.category] || File;
              return (
                <div key={d.id} className="group flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-forest-850/80 p-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brass-400/10 text-brass-400"><Icon className="h-[18px] w-[18px]" /></span>
                  <button onClick={() => setViewing(d)} className="min-w-0 flex-1 text-left">
                    <div className="truncate text-[13.5px] text-white/90">{d.name}</div>
                    <div className="truncate text-[11px] text-white/40">
                      {[CATEGORIES.find((c) => c.id === d.category)?.label, d.trip, size(d.size), new Date(d.created).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })].filter(Boolean).join(' · ')}
                    </div>
                  </button>
                  <div className="flex shrink-0 gap-0.5">
                    <button onClick={() => setViewing(d)} aria-label="View" className="grid h-8 w-8 place-items-center rounded-full text-white/50 hover:bg-white/[0.06] hover:text-white"><Eye className="h-4 w-4" /></button>
                    <button onClick={async () => {
                      const name = window.prompt('Rename', d.name);
                      if (name && name.trim()) { await renameDoc(d.id, { name: name.trim().slice(0, 120) }); refresh(); }
                    }} aria-label="Rename" className="grid h-8 w-8 place-items-center rounded-full text-white/50 hover:bg-white/[0.06] hover:text-white"><Pencil className="h-4 w-4" /></button>
                    <button onClick={async () => { if (window.confirm(`Delete “${d.name}”?`)) { await removeDoc(d.id); refresh(); } }}
                      aria-label="Delete" className="grid h-8 w-8 place-items-center rounded-full text-white/50 hover:bg-rani-500/15 hover:text-rani-400"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-8 text-center text-[11.5px] leading-relaxed text-white/30">
            Encrypted with your passcode (AES-256) and stored only in this browser. Clearing site data deletes the vault; keep originals safe.
            <br /><Link to="/voice" className="text-brass-300/80 hover:text-brass-200">Back to Safar</Link>
          </p>
        </main>
      )}

      {viewing && <Viewer doc={viewing} onClose={closeViewer} />}
    </div>
  );
}
