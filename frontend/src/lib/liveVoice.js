import { LIVE_WS_URL } from './api';
import { commandView } from './viewControl';
import { authToken, deviceId } from './identity';

/**
 * LiveVoiceClient — full-duplex voice with Gemini Live through our server.
 *
 * Mic → AudioWorklet → PCM16 @16 kHz → base64 → WebSocket
 * WebSocket → PCM16 @24 kHz → gapless scheduled playback
 * Barge-in: the server sends `interrupted`; we flush queued audio at once.
 *
 * Handlers: onState(state), onUserText(text), onAgentText(text), onTurnComplete(),
 *           onToolStep(evt), onToolResult(evt), onError(message), onLevel({ input, output }),
 *           onSession({ thread, title, signed_in, free }), onLoginRequired(message)
 * Options: lang, voice, interpret, thread (history thread id for this call)
 * States: connecting | listening | thinking | speaking | closed
 */

const CAPTURE_WORKLET = `
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.buf = [];
    this.pos = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    // linear resample to 16 kHz
    for (; this.pos < ch.length; this.pos += this.ratio) {
      const a = Math.floor(this.pos), b = Math.min(a + 1, ch.length - 1), t = this.pos - a;
      this.buf.push(ch[a] * (1 - t) + ch[b] * t);
    }
    this.pos -= ch.length;
    if (this.buf.length >= 640) {           // 40 ms frames
      const out = new Int16Array(this.buf.length);
      let sum = 0;
      for (let i = 0; i < this.buf.length; i++) {
        const s = Math.max(-1, Math.min(1, this.buf[i]));
        sum += s * s;
        out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      this.port.postMessage({ pcm: out.buffer, rms: Math.sqrt(sum / this.buf.length) }, [out.buffer]);
      this.buf = [];
    }
    return true;
  }
}
registerProcessor('safar-capture', Capture);
`;

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function fromBase64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export class LiveVoiceClient {
  constructor(handlers = {}, options = {}) {
    this.h = handlers;
    this.options = options;
    this.ws = null;
    this.state = 'closed';
    this.sources = new Set();
    this.nextTime = 0;
    this.muted = false;
    this.inputLevel = 0;
    this.raf = null;
  }

  setState(state) {
    if (this.state === state) return;
    this.state = state;
    this.h.onState?.(state);
  }

  async start() {
    this.setState('connecting');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch {
      this.h.onError?.('Microphone permission is needed for live voice.');
      this.setState('closed');
      return;
    }

    this.inCtx = new AudioContext();
    this.outCtx = new AudioContext({ sampleRate: 24000 });
    this.analyser = this.outCtx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.connect(this.outCtx.destination);

    const url = URL.createObjectURL(new Blob([CAPTURE_WORKLET], { type: 'application/javascript' }));
    await this.inCtx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    this.source = this.inCtx.createMediaStreamSource(this.stream);
    this.worklet = new AudioWorkletNode(this.inCtx, 'safar-capture');
    this.source.connect(this.worklet);

    const q = new URLSearchParams({ lang: this.options.lang || 'auto', voice: this.options.voice || 'Aoede' });
    if (this.options.interpret) q.set('interpret', this.options.interpret);
    this.ws = new WebSocket(`${LIVE_WS_URL}?${q}`);
    // first frame says who is calling (token never goes in the URL); the server answers
    // `session` (this call is saved to that thread) or `login_required` (free voice tries used up)
    this.ws.onopen = async () => {
      let token = null;
      try { token = await authToken(); } catch { /* signed out */ }
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'hello', token, device: deviceId(), thread: this.options.thread || null }));
      }
    };
    this.ws.onmessage = (e) => this.onMessage(e.data);
    this.ws.onerror = () => this.h.onError?.('Could not reach the voice server.');
    this.ws.onclose = () => this.cleanup();

    this.worklet.port.onmessage = ({ data }) => {
      this.inputLevel = data.rms;
      if (this.muted || !this.ws || this.ws.readyState !== WebSocket.OPEN || !this.ready) return;
      this.ws.send(JSON.stringify({ type: 'audio', data: toBase64(data.pcm) }));
    };

    this.loopLevels();
  }

  loopLevels() {
    const data = new Uint8Array(256);
    const tick = () => {
      let out = 0;
      if (this.analyser) {
        this.analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        out = Math.sqrt(sum / data.length);
      }
      this.h.onLevel?.({ input: this.muted ? 0 : this.inputLevel, output: out });
      if (this.state === 'speaking' && this.outCtx && this.outCtx.currentTime > this.nextTime + 0.25) {
        this.setState('listening');
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  onMessage(raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    switch (msg.type) {
      case 'session':
        this.h.onSession?.(msg);
        break;
      case 'login_required':
        this.h.onLoginRequired?.(msg.message);
        this.stop();
        break;
      case 'ready':
        this.ready = true;
        this.setState('listening');
        this.h.onReady?.();
        break;
      case 'audio':
        this.play(msg.data);
        break;
      case 'interrupted':
        this.flush();
        this.setState('listening');
        break;
      case 'user_text':
        this.h.onUserText?.(msg.text);
        break;
      case 'agent_text':
        this.h.onAgentText?.(msg.text);
        break;
      case 'turn_complete':
        this.h.onTurnComplete?.();
        break;
      case 'tool_step':
        if (msg.status === 'running') this.setState('thinking');
        this.h.onToolStep?.(msg);
        break;
      case 'tool_result':
        this.h.onToolResult?.(msg);
        break;
      case 'view_command': {
        // The guide asked the page to act; reply with what really happened.
        Promise.resolve(commandView(msg.tool, msg.args || {})).then((result) => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'view_result', id: msg.id, result }));
          }
          this.h.onViewResult?.(msg.tool, result);
        });
        break;
      }
      case 'error':
        this.h.onError?.(msg.message);
        break;
      case 'closed':
        this.h.onError?.(msg.reason === 'time_limit' ? 'Session time limit reached. Tap to start again.' : 'Session ended.');
        this.stop();
        break;
      default:
        break;
    }
  }

  play(b64) {
    if (!this.outCtx) return;
    const pcm = new Int16Array(fromBase64(b64));
    const buf = this.outCtx.createBuffer(1, pcm.length, 24000);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 0x8000;
    const src = this.outCtx.createBufferSource();
    src.buffer = buf;
    src.connect(this.analyser);
    const now = this.outCtx.currentTime;
    this.nextTime = Math.max(this.nextTime, now + 0.04);
    src.start(this.nextTime);
    this.nextTime += buf.duration;
    this.sources.add(src);
    src.onended = () => this.sources.delete(src);
    this.setState('speaking');
  }

  flush() {
    this.sources.forEach((s) => { try { s.stop(); } catch { /* already stopped */ } });
    this.sources.clear();
    this.nextTime = this.outCtx ? this.outCtx.currentTime : 0;
  }

  /** cue: a hidden prompt from the page (e.g. the greeting), not saved as something the user said */
  sendText(text, { cue = false } = {}) {
    if (this.ws?.readyState === WebSocket.OPEN && text.trim()) {
      this.flush();
      this.ws.send(JSON.stringify(cue ? { type: 'text', text, cue: true } : { type: 'text', text }));
      this.setState('thinking');
    }
  }

  /** Show Safar the picture now on screen ({ image_url, label, lat, lon, heading }). */
  sendViewContext(view) {
    if (!view?.image_url || !this.ready || this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'view_context', ...view }));
  }

  setMuted(muted) {
    this.muted = muted;
  }

  stop() {
    try { this.ws?.readyState === WebSocket.OPEN && this.ws.send(JSON.stringify({ type: 'stop' })); } catch { /* closing */ }
    try { this.ws?.close(); } catch { /* closing */ }
    this.cleanup();
  }

  cleanup() {
    if (this.state === 'closed' && !this.stream) return;
    cancelAnimationFrame(this.raf);
    this.flush();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    try { this.worklet?.disconnect(); this.source?.disconnect(); } catch { /* gone */ }
    this.inCtx?.close().catch(() => {});
    this.outCtx?.close().catch(() => {});
    this.inCtx = this.outCtx = this.analyser = null;
    this.ready = false;
    this.ws = null;
    this.h.onLevel?.({ input: 0, output: 0 });
    this.setState('closed');
  }
}
