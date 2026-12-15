import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Phone, MapPin, X, Share2, Check } from 'lucide-react';

/* India's national helplines (public numbers). 112 reaches police, fire and ambulance. */
const NUMBERS = [
  ['100', 'Police'], ['108', 'Ambulance'], ['101', 'Fire'], ['1091', 'Women helpline'],
  ['1363', 'Tourist helpline'], ['139', 'Railway help'], ['1033', 'Highway emergency'], ['1930', 'Cyber fraud'],
];

/**
 * Emergency sheet. Opens instantly (from the SOS button, or when the guide
 * hears someone is in danger) and asks nothing first: one tap calls 112,
 * one tap shares the current location.
 */
export default function SosSheet({ open, onClose, reason }) {
  const [shared, setShared] = useState('');

  const shareLocation = () => {
    if (!navigator.geolocation) { setShared('Location is not available on this device.'); return; }
    setShared('Finding you…');
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const link = `https://maps.google.com/?q=${coords.latitude.toFixed(5)},${coords.longitude.toFixed(5)}`;
      const text = `I need help. My location: ${link}`;
      try {
        if (navigator.share) await navigator.share({ title: 'SOS', text });
        else await navigator.clipboard.writeText(text);
        setShared(navigator.share ? 'Shared.' : 'Copied — paste it to anyone.');
      } catch {
        window.location.href = `sms:?body=${encodeURIComponent(text)}`;
      }
    }, () => setShared('Allow location access to share where you are.'), { enableHighAccuracy: true, timeout: 10000 });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] grid place-items-end bg-black/60 backdrop-blur-sm sm:place-items-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
            className="w-full max-w-md rounded-t-3xl border border-white/10 bg-forest-900 p-5 text-white sm:rounded-3xl">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-rani-400">Emergency</div>
                <div className="mt-1 text-[17px] font-medium">Help is one tap away</div>
                {reason && <div className="mt-1 text-[12.5px] text-white/55">{reason}</div>}
              </div>
              <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-white/50 hover:text-white" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>

            <a href="tel:112" className="flex items-center justify-center gap-3 rounded-2xl bg-rani-500 py-4 text-[17px] font-semibold transition-colors hover:bg-rani-600">
              <Phone className="h-5 w-5" /> Call 112
            </a>
            <button onClick={shareLocation} className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 py-3 text-[13.5px] text-white/85 hover:bg-white/[0.04]">
              {shared === 'Shared.' ? <Check className="h-4 w-4 text-peacock-300" /> : <Share2 className="h-4 w-4" />} Share my live location
            </button>
            {shared && <div className="mt-1.5 flex items-center justify-center gap-1 text-[11.5px] text-white/50"><MapPin className="h-3 w-3" />{shared}</div>}

            <div className="mt-4 grid grid-cols-2 gap-2">
              {NUMBERS.map(([n, label]) => (
                <a key={n} href={`tel:${n}`} className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2.5 hover:bg-white/[0.08]">
                  <span className="text-[12px] text-white/65">{label}</span>
                  <span className="font-mono text-[13px] text-brass-300">{n}</span>
                </a>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
