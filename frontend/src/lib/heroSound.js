/* Hero sounds, synthesised in the browser with the Web Audio API (no audio files, nothing to license):
   - whoosh(): a soft airy sweep plus a bell, played when you switch places,
   - ambient: a quiet tanpura-style drone (Pa · Sa' · Sa' · Sa plucks over a low pad), toggled by the speaker button. */

let ctx = null;
let master = null;

function audio() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

let noiseBuf = null;
function noise(c) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

/** A short airy whoosh with a soft bell on top. */
export function whoosh(volume = 0.22) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime;

  const src = c.createBufferSource();
  src.buffer = noise(c);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.4;
  bp.frequency.setValueAtTime(350, t);
  bp.frequency.exponentialRampToValueAtTime(2600, t + 0.35);
  bp.frequency.exponentialRampToValueAtTime(900, t + 0.75);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.18);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
  src.connect(bp).connect(g).connect(master);
  src.start(t);
  src.stop(t + 0.85);

  // bell: two sine partials, slightly detuned
  [[987.77, 1], [1975.5, 0.35]].forEach(([f, amp]) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const bg = c.createGain();
    bg.gain.setValueAtTime(0.0001, t + 0.12);
    bg.gain.exponentialRampToValueAtTime(volume * 0.28 * amp, t + 0.14);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(bg).connect(master);
    o.start(t + 0.12);
    o.stop(t + 1.45);
  });
}

/* ── ambient tanpura ─────────────────────────────────────────────────────────── */
const SA = 130.81; // C3
const CYCLE = [SA * 0.75, SA * 2, SA * 2, SA]; // Pa (low) · Sa' · Sa' · Sa
let amb = null;

function pluck(c, out, f, t) {
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = f;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 6;
  lp.frequency.setValueAtTime(2400, t);
  lp.frequency.exponentialRampToValueAtTime(500, t + 2.2); // the buzzy "jawari" glide
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
  o.connect(lp).connect(g).connect(out);
  o.start(t);
  o.stop(t + 3.3);
}

export function startAmbient() {
  const c = audio();
  if (!c || amb) return;
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, c.currentTime);
  out.gain.exponentialRampToValueAtTime(0.9, c.currentTime + 2.5);
  out.connect(master);

  // low pad: Sa and Pa, gently breathing
  const pad = [SA / 2, SA * 0.75].map((f) => {
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const g = c.createGain();
    g.gain.value = 0.035;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.07 + Math.random() * 0.05;
    const lg = c.createGain();
    lg.gain.value = 0.015;
    lfo.connect(lg).connect(g.gain);
    o.connect(g).connect(out);
    o.start();
    lfo.start();
    return [o, lfo];
  });

  let step = 0;
  let next = c.currentTime + 0.3;
  const tick = () => {
    while (next < c.currentTime + 0.6) {
      pluck(c, out, CYCLE[step % CYCLE.length], next);
      next += step % CYCLE.length === CYCLE.length - 1 ? 1.6 : 0.9;
      step += 1;
    }
  };
  tick();
  const timer = setInterval(tick, 200);
  amb = { out, pad, timer };
}

export function stopAmbient() {
  if (!amb || !ctx) return;
  const { out, pad, timer } = amb;
  amb = null;
  clearInterval(timer);
  const t = ctx.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setValueAtTime(out.gain.value, t);
  out.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
  setTimeout(() => { pad.forEach(([o, l]) => { o.stop(); l.stop(); }); out.disconnect(); }, 1400);
}

export const ambientOn = () => Boolean(amb);
