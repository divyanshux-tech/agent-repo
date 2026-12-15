import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BatteryMedium, Check, Copy, Hospital, Loader2, MapPin, MessageCircle, Phone, Plus, ShieldAlert, Siren, Trash2, Users, Volume2, VolumeX, X,
} from 'lucide-react';
import {
  NATIONAL, battery, buildSOSMessage, loadContacts, locate, mapsLink, reverseGeocode, safetyBrief, saveContacts, smsUrl,
  startSiren, stopSiren, whatsappUrl,
} from '../../lib/safety';

/* eslint-disable react/prop-types */
/**
 * The SOS panel. Opened by the floating SOS button, the Safety page, or by the chat / voice agent when it hears
 * someone is in danger (SHOW_SOS). It asks nothing first: 112 is one tap; location, battery and the nearest help
 * load in the background.
 *  - WhatsApp SOS: a ready message with live location, address, time, battery, sent to each trusted contact.
 *  - Helplines: national numbers + the nearest police stations and hospitals from OpenStreetMap.
 *  - Trusted contacts: saved on this device only.
 */
const TABS = [['whatsapp', 'WhatsApp SOS', MessageCircle], ['helplines', 'Helplines & nearest help', Phone], ['contacts', 'Trusted contacts', Users]];

export default function SosModal({ open, onClose, reason, trip }) {
  const [tab, setTab] = useState('whatsapp');
  const [pos, setPos] = useState(null);
  const [gpsErr, setGpsErr] = useState('');
  const [address, setAddress] = useState('');
  const [batt, setBatt] = useState(null);
  const [note, setNote] = useState(reason || '');
  const [contacts, setContacts] = useState(loadContacts);
  const [draft, setDraft] = useState({ name: '', phone: '' });
  const [near, setNear] = useState(null);
  const [alarm, setAlarm] = useState(false);
  const [copied, setCopied] = useState(false);

  const refresh = useCallback(async () => {
    setGpsErr('');
    battery().then(setBatt);
    try {
      const quick = await locate({ precise: false }).catch(() => null);
      if (quick) setPos(quick);
      const p = await locate({ precise: true }).catch((e) => { if (!quick) throw e; return quick; });
      setPos(p);
      reverseGeocode(p.lat, p.lon).then((a) => setAddress(a.label));
      safetyBrief({ lat: p.lat, lon: p.lon }).then((b) => setNear(b.nearest || null)).catch(() => setNear(false));
    } catch (e) { setGpsErr(e.message); }
  }, []);

  useEffect(() => {
    if (!open) { stopSiren(); setAlarm(false); return undefined; }
    if (reason) setNote(reason);
    refresh();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => stopSiren(), []);

  const message = buildSOSMessage({ pos, address, batt, note, trip });
  const toggleAlarm = () => { if (alarm) stopSiren(); else startSiren(); setAlarm(!alarm); };
  const copy = async () => { try { await navigator.clipboard.writeText(message); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* denied */ } };
  const addContact = () => {
    if (!draft.name.trim() || draft.phone.replace(/\D/g, '').length < 10) return;
    const next = [...contacts, { name: draft.name.trim().slice(0, 30), phone: draft.phone.trim() }].slice(0, 5);
    setContacts(next); saveContacts(next); setDraft({ name: '', phone: '' });
  };
  const removeContact = (i) => { const next = contacts.filter((_, k) => k !== i); setContacts(next); saveContacts(next); };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[95] grid place-items-end bg-black/70 backdrop-blur-sm sm:place-items-center sm:p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} role="dialog" aria-modal="true" aria-label="Emergency SOS">
          <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] border border-white/10 bg-pine-950 p-5 text-white sm:rounded-[28px] sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="relative grid h-11 w-11 place-items-center rounded-full bg-rani-500">
                  <span className="absolute inset-0 animate-ping rounded-full bg-rani-500/50" /><ShieldAlert size={20} className="relative" />
                </span>
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-[0.22em] text-rani-400">Emergency SOS</div>
                  <div className="text-[19px] font-light tracking-[-0.02em]">Help is one tap away</div>
                </div>
              </div>
              <button onClick={onClose} className="rounded-full border border-white/15 px-3 py-1.5 text-[12px] text-white/70 hover:text-white" aria-label="Close">Esc <X size={13} className="inline" /></button>
            </div>

            {/* status strip */}
            <div className="mt-5 grid gap-2 sm:grid-cols-3">
              <a href="tel:112" className="flex items-center justify-center gap-2 rounded-2xl bg-rani-500 py-4 text-[17px] font-medium hover:bg-rani-600 sm:col-span-1"><Phone size={18} /> Call 112</a>
              <div className="flex items-center gap-2 rounded-2xl bg-white/[0.06] px-4 py-3 text-[12.5px] sm:col-span-1">
                <MapPin size={16} className={pos ? 'text-zest-300' : 'text-white/40'} />
                <span className="min-w-0">{pos ? <><b className="font-medium">GPS locked</b><span className="block truncate text-white/55">±{pos.accuracy} m{address ? ` · ${address}` : ''}</span></> : gpsErr || <span className="inline-flex items-center gap-1 text-white/60"><Loader2 size={12} className="animate-spin" /> Finding you…</span>}</span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-white/[0.06] px-4 py-3 text-[12.5px]">
                <span className="inline-flex items-center gap-1.5"><BatteryMedium size={16} className="text-white/60" /> {batt ? `${batt.level}%` : '—'}</span>
                <button onClick={toggleAlarm} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium ${alarm ? 'bg-rani-500 text-white' : 'bg-white/10 text-white'}`}>
                  {alarm ? <VolumeX size={13} /> : <Volume2 size={13} />} {alarm ? 'Stop alarm' : 'Sound alarm'}
                </button>
              </div>
            </div>

            <div className="mt-5 flex gap-1 overflow-x-auto rounded-full bg-white/[0.06] p-1">
              {TABS.map(([k, l, I]) => (
                <button key={k} onClick={() => setTab(k)} className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[12.5px] ${tab === k ? 'bg-white text-pine-950' : 'text-white/70'}`}><I size={14} /> {l}</button>
              ))}
            </div>

            {tab === 'whatsapp' && (
              <div className="mt-4">
                <label className="text-[11.5px] uppercase tracking-[0.16em] text-white/45" htmlFor="sos-note">What’s happening (optional)</label>
                <input id="sos-note" value={note} onChange={(e) => setNote(e.target.value.slice(0, 160))} placeholder="e.g. Car broke down on the ghat road, two of us"
                  className="mt-1.5 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-[14px] placeholder:text-white/30 focus:border-zest-300/60 focus:outline-none" />
                <pre className="mt-3 max-h-44 overflow-y-auto whitespace-pre-wrap rounded-2xl bg-black/30 p-4 font-sans text-[12.5px] leading-relaxed text-white/80">{message}</pre>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {contacts.length ? contacts.map((c) => (
                    <a key={c.phone} href={whatsappUrl(c.phone, message)} target="_blank" rel="noreferrer"
                      className="flex items-center justify-between rounded-2xl bg-[#1f9d55] px-4 py-3 text-[13.5px] font-medium hover:brightness-110">
                      <span className="inline-flex items-center gap-2"><MessageCircle size={16} /> Send to {c.name}</span><span className="text-white/70">→</span>
                    </a>
                  )) : (
                    <a href={whatsappUrl('', message)} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-2xl bg-[#1f9d55] px-4 py-3 text-[13.5px] font-medium hover:brightness-110">
                      <MessageCircle size={16} /> Open WhatsApp and pick someone
                    </a>
                  )}
                  <a href={smsUrl(contacts[0]?.phone, message)} className="flex items-center justify-center gap-2 rounded-2xl border border-white/15 px-4 py-3 text-[13px]">Send as SMS instead</a>
                  <button onClick={copy} className="flex items-center justify-center gap-2 rounded-2xl border border-white/15 px-4 py-3 text-[13px]">{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy message'}</button>
                  {!contacts.length && <button onClick={() => setTab('contacts')} className="rounded-2xl border border-dashed border-white/20 px-4 py-3 text-[13px] text-white/70">Add trusted contacts for one-tap SOS</button>}
                </div>
                {pos && <a href={mapsLink(pos.lat, pos.lon)} target="_blank" rel="noreferrer" className="mt-3 inline-block text-[12px] text-zest-300 underline-offset-2 hover:underline">Check my pin on the map</a>}
              </div>
            )}

            {tab === 'helplines' && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {NATIONAL.map((x) => (
                    <a key={x.n} href={`tel:${x.n}`} className={`rounded-2xl px-3.5 py-3 hover:bg-white/[0.1] ${x.hot ? 'bg-white/[0.09]' : 'bg-white/[0.04]'}`}>
                      <div className="font-heading text-[20px] font-light text-zest-300">{x.n}</div>
                      <div className="text-[12px] text-white/70">{x.name}</div>
                    </a>
                  ))}
                </div>
                <div>
                  <div className="text-[11.5px] uppercase tracking-[0.16em] text-white/45">Nearest to you (OpenStreetMap)</div>
                  {near === null && <p className="mt-2 text-[12.5px] text-white/50">{pos ? 'Looking up police and hospitals near you…' : 'Waiting for your location…'}</p>}
                  {near === false && <p className="mt-2 text-[12.5px] text-white/50">Couldn’t reach the map service. 112 still works everywhere.</p>}
                  {near && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {[...(near.police || []).slice(0, 2).map((p) => ({ ...p, k: 'Police' })), ...(near.hospitals || []).slice(0, 2).map((p) => ({ ...p, k: 'Hospital' }))].map((p) => (
                        <div key={`${p.k}${p.name}`} className="rounded-2xl bg-white/[0.05] p-3.5 text-[12.5px]">
                          <div className="flex items-center gap-1.5 text-white/55">{p.k === 'Police' ? <Siren size={13} /> : <Hospital size={13} />} {p.k}{p.distance_km != null ? ` · ${p.distance_km} km` : ''}</div>
                          <div className="mt-1 text-[14px]">{p.name}</div>
                          <div className="mt-2 flex gap-3">
                            {p.phone && <a className="text-zest-300" href={`tel:${p.phone}`}>Call</a>}
                            {p.lat && <a className="text-zest-300" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`}>Directions</a>}
                          </div>
                        </div>
                      ))}
                      {!(near.police || []).length && !(near.hospitals || []).length && <p className="text-[12.5px] text-white/50">Nothing mapped nearby. Dial 112.</p>}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'contacts' && (
              <div className="mt-4">
                <p className="text-[12.5px] font-light text-white/55">Up to five people. Saved on this device only, never on our servers.</p>
                <ul className="mt-3 space-y-2">
                  {contacts.map((c, i) => (
                    <li key={c.phone} className="flex items-center justify-between rounded-2xl bg-white/[0.05] px-4 py-3 text-[13.5px]">
                      <span>{c.name} <span className="text-white/45">· {c.phone}</span>{i === 0 && <span className="ml-2 rounded-full bg-zest-300/20 px-2 py-0.5 text-[10.5px] text-zest-300">Primary</span>}</span>
                      <span className="flex items-center gap-3"><a href={`tel:${c.phone}`} aria-label={`Call ${c.name}`}><Phone size={15} /></a><button onClick={() => removeContact(i)} aria-label={`Remove ${c.name}`}><Trash2 size={15} className="text-white/50" /></button></span>
                    </li>
                  ))}
                </ul>
                {contacts.length < 5 && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Name"
                      className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-[13.5px] placeholder:text-white/30 focus:outline-none" />
                    <input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder="Mobile, e.g. 98xxxxxxxx" inputMode="tel"
                      className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-[13.5px] placeholder:text-white/30 focus:outline-none" />
                    <button onClick={addContact} className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-zest-300 px-4 py-3 text-[13px] font-medium text-pine-950"><Plus size={14} /> Add</button>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* The floating red SOS button, bottom-left on every page that includes it. */
export function FloatingSOS({ trip }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label="Emergency SOS"
        className="fixed bottom-5 left-5 z-[70] grid h-14 w-14 place-items-center rounded-full bg-rani-500 text-white shadow-[0_10px_30px_-8px_rgba(220,38,90,0.7)] ring-4 ring-rani-500/20 transition-transform hover:scale-105">
        <ShieldAlert size={20} /><span className="-mt-1 text-[9px] font-semibold tracking-[0.12em]">SOS</span>
      </button>
      <SosModal open={open} onClose={() => setOpen(false)} trip={trip} />
    </>
  );
}
