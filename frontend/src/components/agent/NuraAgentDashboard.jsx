/**
 * NuraAgentDashboard — Production-grade Voice + Text Travel Agent UI
 *
 * VOICE PIPELINE:
 *   - Start button on the orb → MediaRecorder → WebSocket → Groq Whisper ASR
 *   - TRANSCRIPT_INTERIM: show live dim user bubble in chat
 *   - TRANSCRIPT_FINAL:   solidify user bubble
 *   - AGENT_THINKING:     show animated thinking bubble + speak it via TTS
 *   - AGENT_RESPONSE_TEXT: show agent bubble in chat, speak via Web Speech API
 *   - SHOW_DESTINATION_CARDS: render place cards carousel in chat
 *   - SHOW_TRAVEL_RESULTS: render FlightCard + TrainCard in chat
 *   - SHOW_HOTEL_RESULTS: render hotel cards in chat
 *   - SHOW_ITINERARY: render ItineraryView component in chat
 *   - SHOW_KNOWLEDGE: render knowledge answer card in chat
 *   - STATE_CHANGE → drive VoiceSphere animation
 *   - TTS_SPEAK → Web Speech API with Indian female voice
 *
 * TEXT PIPELINE:
 *   - POST /chat → SSE stream → parse events → update chat messages
 *   - Same card rendering as voice
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Mic, Square, History, MoreVertical, Plane, Building2, Train, MessageSquarePlus,
  Compass, MapPin, Star, ArrowUpRight, Rotate3d, Headphones, PhoneOff, AudioLines,
  Pin, Pencil, Trash2, LogOut,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AgentInput } from './AgentInput';
import { VoiceSphere } from './VoiceSphere';
import { ItineraryView } from './ItineraryView';
import { ChatMessage } from './ChatMessage';
import { RightSidebarPanel } from './RightSidebarPanel';
import FlightCard from '../ui/FlightCard';
import TrainCard from '../ui/TrainCard';
import { useSmartAuth } from '../auth/AuthProvider';
import { supabase } from '../../lib/supabase';
import PanoramaPanel from '../panorama/PanoramaPanel';
import { LogoMark } from '../brand/Logo';
import { IMG } from '../brand/media';
import { VoiceBars } from '../fx/Motion';

const BACKEND_WS  = import.meta.env.VITE_WS_URL  || 'ws://localhost:8000';
const BACKEND_API = import.meta.env.VITE_API_URL  || 'http://localhost:8000';

// ── Sidebar nav item ─────────────────────────────────────────────────────────
const SidebarItem = ({ icon, label, isOpen, onClick, active, accent = false }) => (
  <motion.div
    onClick={onClick}
    role="button"
    className={`group relative flex h-[46px] cursor-pointer items-center overflow-hidden rounded-[14px] px-[13px] transition-colors ${
      accent
        ? 'bg-saffron-gradient text-white shadow-glow'
        : active
          ? 'bg-white/[0.12] text-white'
          : 'text-white/60 hover:bg-white/[0.07] hover:text-white'
    }`}
    whileHover={{ x: 2 }}
    whileTap={{ scale: 0.96 }}
  >
    {active && !accent && (
      <motion.span layoutId="sidebar-active" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-gradient-to-b from-marigold-400 to-rani-500" />
    )}
    <div className="flex h-[20px] w-[20px] shrink-0 items-center justify-center">{icon}</div>
    <AnimatePresence>
      {isOpen && (
        <motion.span
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -10 }}
          transition={{ duration: 0.18 }}
          className="ml-3 whitespace-nowrap text-[14px] font-semibold"
        >
          {label}
        </motion.span>
      )}
    </AnimatePresence>
  </motion.div>
);

// ── Thinking bubble ──────────────────────────────────────────────────────────
const ThinkingBubble = ({ text }) => (
  <div className="flex max-w-[80%] items-center gap-3 rounded-2xl rounded-tl-sm border border-saffron-500/15 bg-gradient-to-r from-saffron-500/10 to-rani-500/10 px-4 py-3">
    <div className="flex shrink-0 gap-1">
      {[0, 150, 300].map(d => (
        <div key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-saffron-500" style={{ animationDelay: `${d}ms` }} />
      ))}
    </div>
    {text && <p className="text-[13px] italic leading-relaxed text-ink-500">{text}</p>}
  </div>
);

// ── Hotel card ───────────────────────────────────────────────────────────────
const HotelCard = ({ hotel }) => (
  <motion.div
    whileHover={{ y: -4 }}
    className="group w-[240px] min-w-[240px] shrink-0 overflow-hidden rounded-[20px] border border-ink-900/[0.06] bg-white shadow-card transition-shadow hover:shadow-lift"
  >
    <div className="relative h-[96px] overflow-hidden bg-gradient-to-br from-ink-800 to-ink-950">
      <div className="bg-jaali-light absolute inset-0 opacity-70" />
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-rani-500/30 blur-2xl transition-transform duration-500 group-hover:scale-125" />
      <div className="absolute left-3 top-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
        <Building2 size={16} className="text-white" />
      </div>
      {hotel.rating && (
        <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-bold text-ink-900">
          <Star size={10} className="fill-marigold-500 text-marigold-500" /> {hotel.rating}
        </span>
      )}
      <div className="absolute bottom-2.5 left-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white/70">{hotel.category} · {hotel.price_band}</div>
    </div>
    <div className="p-4">
      <div className="mb-3 line-clamp-2 font-display text-[16px] font-medium leading-tight text-ink-900">{hotel.name}</div>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-[18px] font-bold text-ink-900">₹{(hotel.price_total_inr || 0).toLocaleString('en-IN')}</div>
          <div className="text-[11px] text-ink-400">total · {hotel.nights} nights</div>
        </div>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-900/5 text-ink-500 transition-all group-hover:bg-saffron-gradient group-hover:text-white">
          <ArrowUpRight size={15} />
        </span>
      </div>
      {hotel.cancellation && (
        <div className="mt-3 rounded-lg bg-peacock-500/10 px-2.5 py-1.5 text-[11px] font-medium text-peacock-700">
          {hotel.cancellation}
        </div>
      )}
    </div>
  </motion.div>
);

// ── Place card ────────────────────────────────────────────────────────────────
const PlaceCard = ({ card }) => (
  <motion.div
    whileHover={{ y: -6 }}
    transition={{ type: 'spring', stiffness: 300, damping: 20 }}
    className="group relative h-[240px] w-[200px] shrink-0 cursor-pointer overflow-hidden rounded-[22px] bg-ink-900 shadow-card hover:shadow-lift"
  >
    <img src={card.image_url} alt={card.name} className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" onError={e => e.target.style.display='none'} />
    <div className="absolute inset-0 bg-gradient-to-t from-ink-950/95 via-ink-950/30 to-transparent" />
    <div className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-saffron-600 backdrop-blur">
      {card.category}
    </div>
    {card.rating && (
      <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-ink-950/60 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
        <Star size={9} className="fill-marigold-400 text-marigold-400" /> {card.rating}
      </div>
    )}
    <div className="absolute inset-x-0 bottom-0 p-3.5">
      <div className="mb-1 font-display text-[17px] font-medium leading-tight text-white">{card.name}</div>
      <div className="line-clamp-2 text-[11.5px] leading-snug text-white/70">{card.description}</div>
    </div>
  </motion.div>
);

// ── Quick suggestion chip ────────────────────────────────────────────────────
const QuickChip = ({ label, onClick }) => (
  <motion.button
    onClick={onClick}
    whileHover={{ y: -2 }}
    whileTap={{ scale: 0.95 }}
    className="rounded-full border border-ink-900/10 bg-white px-4 py-2 text-[12.5px] font-semibold text-ink-700 shadow-card transition-colors hover:border-saffron-500/40 hover:text-saffron-600"
  >
    {label}
  </motion.button>
);

// ── Section label used above card rows ───────────────────────────────────────
const RowLabel = ({ icon: Icon, children, tint = 'text-saffron-600 bg-saffron-500/10' }) => (
  <div className="mb-3 ml-11 flex items-center gap-2">
    <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${tint}`}><Icon size={13} /></span>
    <span className="text-[12px] font-bold uppercase tracking-[0.16em] text-ink-500">{children}</span>
  </div>
);

// ═══════════════════════════════════════════════════════════════════════════════
export const NuraAgentDashboard = () => {
  const navigate = useNavigate();
  const [isSidebarOpen,  setIsSidebarOpen]  = useState(false);
  const [isVoiceMode,    setIsVoiceMode]    = useState(false);
  const [isChatActive,   setIsChatActive]   = useState(false);
  const [activeRightPanel, setActiveRightPanel] = useState(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [activeHistoryMenu, setActiveHistoryMenu] = useState(null);

  // Voice state
  const [voiceState,    setVoiceState]    = useState('IDLE');
  const [isWsConnected, setIsWsConnected] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [agentSpeaking,  setAgentSpeaking]  = useState('');
  const [reasoningState, setReasoningState] = useState('');

  // Chat messages
  const [messages, setMessages] = useState([]);
  const [historyThreads, setHistoryThreads] = useState([]);

  // Panorama panel
  const [activePanorama, setActivePanorama] = useState(null); // { scene, narration, relatedScenes, quickActions }
  
  // Edit mode
  const [editInputValue, setEditInputValue] = useState('');

  const { user, getToken } = useSmartAuth();
  const wsRef              = useRef(null);
  const mediaRecorderRef   = useRef(null);
  const recognitionRef     = useRef(null);
  const audioChunksRef     = useRef([]);
  const tripStateRef       = useRef({});
  const sessionIdRef       = useRef(`voice-${Date.now()}`);
  const chatBottomRef      = useRef(null);
  const audioRef           = useRef(null); // Reference for backend audio playback
  const audioQueueRef      = useRef([]);   // Queue for streaming TTS chunks
  const isPlayingAudioRef  = useRef(false);
  const activePanoramaRef  = useRef(false);
  const hiddenCardsRef     = useRef([]);
  const audioContextRef    = useRef(null);
  const nextPcmTimeRef     = useRef(0);

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Fetch History ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (user && !user.id.startsWith("mock_")) {
      const fetchHistory = async () => {
        try {
          const res = await fetch(`${BACKEND_API}/history?user_id=${user.id}`);
          if (res.ok) {
            const data = await res.json();
            setHistoryThreads(data);
          }
        } catch (err) {
          console.error("Failed to load history", err);
        }
      };
      fetchHistory();
    }
  }, [user]);

  const loadThread = async (tripId) => {
    if (!user) return;
    try {
      const res = await fetch(`${BACKEND_API}/history/${tripId}?user_id=${user.id}`);
      if (res.ok) {
        const data = await res.json();
        const loadedMessages = data.messages.map((m) => ({
          id: m.id,
          role: m.role === "assistant" ? "agent" : "user",
          content: m.content,
        }));
        setMessages(loadedMessages);
        if (data.memory) {
          tripStateRef.current = { ...tripStateRef.current, ...data.memory, trip_id: tripId };
        } else {
          tripStateRef.current.trip_id = tripId;
        }
        setIsChatActive(true);
        setActiveRightPanel(null);
      }
    } catch (err) {
      console.error("Failed to load thread", err);
    }
  };

  const handleRenameTrip = async (e, tripId) => {
    e.stopPropagation();
    const newTitle = prompt("Enter new title:");
    if (!newTitle) return;
    try {
      await fetch(`${BACKEND_API}/history/${tripId}/rename?user_id=${user.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: newTitle })
      });
      setHistoryThreads(prev => prev.map(t => t.id === tripId ? { ...t, title: newTitle } : t));
    } catch (err) {}
    setActiveHistoryMenu(null);
  };

  const handleDeleteTrip = async (e, tripId) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this trip?")) return;
    try {
      await fetch(`${BACKEND_API}/history/${tripId}?user_id=${user.id}`, { method: 'DELETE' });
      setHistoryThreads(prev => prev.filter(t => t.id !== tripId));
      if (tripStateRef.current.trip_id === tripId) {
        setIsChatActive(false);
        setMessages([]);
      }
    } catch (err) {}
    setActiveHistoryMenu(null);
  };

  const handlePinTrip = async (e, tripId, currentPinned) => {
    e.stopPropagation();
    try {
      await fetch(`${BACKEND_API}/history/${tripId}/pin?user_id=${user.id}&pinned=${!currentPinned}`, { method: 'PATCH' });
      setHistoryThreads(prev => prev.map(t => t.id === tripId ? { ...t, is_pinned: !currentPinned } : t).sort((a,b) => (b.is_pinned?1:0) - (a.is_pinned?1:0)));
    } catch (err) {}
    setActiveHistoryMenu(null);
  };

  // ── Gemini Live PCM Audio Stream Player (24kHz Web Audio API) ─────────────
  const playPcmAudio = useCallback((base64Data, sampleRate = 24000) => {
    try {
      if (!audioContextRef.current) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioContextRef.current = new AudioContextClass({ sampleRate });
      }
      const ctx = audioContextRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const binaryStr = atob(base64Data);
      const len = binaryStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }

      // Convert 16-bit signed PCM to Float32
      const int16Array = new Int16Array(bytes.buffer);
      const float32Array = new Float32Array(int16Array.length);
      for (let i = 0; i < int16Array.length; i++) {
        float32Array[i] = int16Array[i] / 32768.0;
      }

      const audioBuffer = ctx.createBuffer(1, float32Array.length, sampleRate);
      audioBuffer.getChannelData(0).set(float32Array);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      const currentTime = ctx.currentTime;
      const startTime = Math.max(currentTime, nextPcmTimeRef.current);
      source.start(startTime);
      nextPcmTimeRef.current = startTime + audioBuffer.duration;
      setVoiceState('SPEAKING');

      source.onended = () => {
        if (ctx.currentTime >= nextPcmTimeRef.current - 0.05) {
          setVoiceState('IDLE');
        }
      };
    } catch (err) {
      console.error('PCM audio playback error:', err);
    }
  }, []);

  // ── TTS helper (Native Edge TTS Backend with Queuing) ─────────────────────
  const playNextInQueue = useCallback(() => {
    if (audioQueueRef.current.length === 0) {
      isPlayingAudioRef.current = false;
      setVoiceState('IDLE');
      setLiveTranscript('');
      return;
    }

    isPlayingAudioRef.current = true;
    setVoiceState('SPEAKING');
    
    const { text, lang } = audioQueueRef.current.shift();
    setAgentSpeaking(text);

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000';
    const audioUrl = `${apiUrl}/api/voice/tts?text=${encodeURIComponent(text)}&lang=${lang}`;
    
    const audio = new Audio(audioUrl);
    audioRef.current = audio;
    
    audio.onended = () => {
      playNextInQueue();
    };
    
    audio.play().catch(e => {
      console.error("Audio play failed:", e);
      playNextInQueue();
    });
  }, []);

  const speak = useCallback((text, lang = 'hi-IN') => {
    if (!text) return;
    
    audioQueueRef.current.push({ text, lang });
    
    if (!isPlayingAudioRef.current) {
      playNextInQueue();
    }
  }, [playNextInQueue]);

  const stopSpeaking = useCallback(() => {
    audioQueueRef.current = [];
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
      nextPcmTimeRef.current = 0;
    }
    isPlayingAudioRef.current = false;
    setVoiceState('IDLE');
    setAgentSpeaking('');
  }, []);

  // ── Add message to chat ───────────────────────────────────────────────────
  const addMessage = useCallback((msg) => {
    setMessages(prev => [...prev, { id: Date.now() + Math.random(), ...msg }]);
  }, []);

  const replaceOrAdd = useCallback((matcher, newMsg) => {
    setMessages(prev => {
      const idx = prev.findLastIndex(matcher);
      if (idx === -1) return [...prev, { id: Date.now(), ...newMsg }];
      const next = [...prev];
      next[idx] = { ...next[idx], ...newMsg };
      return next;
    });
  }, []);

  // ── WS message handler ────────────────────────────────────────────────────
  const handleWsMessage = useCallback((msg) => {
    switch (msg.type) {

      case 'CONNECTION_ESTABLISHED':
        setIsWsConnected(true);
        setVoiceState('IDLE');
        // Removed hardcoded initial greeting to prevent robotic voice override.
        break;

      case 'STATE_CHANGE':
        setVoiceState(msg.state);
        break;

      case 'LANGUAGE_DETECTED':
        // Remember for TTS
        break;

      case 'TRANSCRIPT_INTERIM':
        setLiveTranscript(msg.text || '...');
        setVoiceState('LISTENING');
        // Show interim user bubble (styled dim)
        replaceOrAdd(m => m.isInterim, {
          role: 'user', content: msg.text || '...', isInterim: true,
        });
        break;

      case 'TRANSCRIPT_FINAL':
        setLiveTranscript('');
        // Solidify the user bubble
        replaceOrAdd(m => m.isInterim, {
          role: 'user', content: msg.text, isInterim: false,
        });
        break;

      case 'AGENT_THINKING':
        setVoiceState('PROCESSING');
        setAgentSpeaking(msg.text || '');
        setReasoningState(msg.text || 'Connected to API. Searching results...');
        replaceOrAdd(m => m.isThinkingBubble, {
          role: 'thinking', content: msg.text, isThinkingBubble: true,
        });
        speak(msg.text, msg.language || 'hi-IN');
        break;

      case 'AGENT_RESPONSE_TEXT':
      case 'AGENT_RESPONSE_CHUNK':
        setReasoningState('');
        setAgentSpeaking(msg.text);
        // Remove thinking bubble, add agent reply chunk
        setMessages(prev => {
          const noThink = prev.filter(m => !m.isThinkingBubble);
          
          // If it's a chunk, try to append to the last agent message
          if (msg.type === 'AGENT_RESPONSE_CHUNK') {
            const lastMsg = noThink[noThink.length - 1];
            if (lastMsg && lastMsg.role === 'agent' && !lastMsg.isComplete) {
              const updated = [...noThink];
              updated[updated.length - 1] = { ...lastMsg, content: lastMsg.content + " " + msg.text };
              return updated;
            } else {
              return [...noThink, { id: Date.now(), role: 'agent', content: msg.text, language: msg.language, isComplete: false }];
            }
          } else {
             // Mark last agent message as complete if it's the final text, or just add
             return [...noThink, { id: Date.now(), role: 'agent', content: msg.text, language: msg.language, isComplete: true }];
          }
        });
        break;

      case 'TTS_SPEAK':
        speak(msg.text, msg.language || 'hi-IN');
        break;

      case 'SHOW_DESTINATION_CARDS':
        if (activePanoramaRef.current) {
          hiddenCardsRef.current.push({ role: 'cards', cardType: 'destination', destination: msg.destination, cards: msg.cards });
        } else {
          addMessage({ role: 'cards', cardType: 'destination', destination: msg.destination, cards: msg.cards });
        }
        break;

      case 'SHOW_TRAVEL_RESULTS':
        if (activePanoramaRef.current) {
          hiddenCardsRef.current.push({ role: 'cards', cardType: 'travel', origin: msg.origin, destination: msg.destination, flights: msg.flights || [], trains: msg.trains || [] });
        } else {
          addMessage({ role: 'cards', cardType: 'travel', origin: msg.origin, destination: msg.destination, flights: msg.flights || [], trains: msg.trains || [] });
        }
        break;

      case 'tool_step':
        // e.g. "Calling OpenTravel API..."
        setMessages(prev => {
          let newM = [...prev];
          if (newM.length > 0 && newM[newM.length - 1].role === 'thinking') {
             newM.pop();
          }
          const last = newM[newM.length - 1];
          if (last && last.role === 'tool_steps') {
            last.steps = last.steps || [];
            if (msg.status === 'running') {
              last.steps.push({ message: msg.message, status: 'running' });
            } else {
              // find last running and complete it
              const runIdx = last.steps.findLastIndex(s => s.status === 'running');
              if (runIdx >= 0) last.steps[runIdx].status = msg.status;
            }
          } else {
            newM.push({ id: Date.now(), role: 'tool_steps', steps: [{ message: msg.message, status: msg.status || 'running' }] });
          }
          return newM;
        });
        break;

      case 'SHOW_HOTEL_RESULTS':
        if (activePanoramaRef.current) {
          hiddenCardsRef.current.push({ role: 'cards', cardType: 'hotels', destination: msg.destination, hotels: msg.hotels || [] });
        } else {
          addMessage({ role: 'cards', cardType: 'hotels', destination: msg.destination, hotels: msg.hotels || [] });
        }
        break;

      case 'SHOW_ITINERARY':
        addMessage({
          role: 'cards',
          cardType: 'itinerary',
          itinerary: msg.itinerary,
        });
        break;

      case 'SHOW_KNOWLEDGE':
        addMessage({
          role: 'agent',
          content: msg.answer,
          isKnowledge: true,
          destination: msg.destination,
        });
        break;

      case 'AUDIO_OUTPUT':
        if (msg.audio_b64) {
          playPcmAudio(msg.audio_b64, 24000);
        }
        break;

      case 'AGENT_TRANSCRIPT':
        setVoiceState('SPEAKING');
        setAgentSpeaking(msg.text);
        setMessages(prev => {
          const noThink = prev.filter(m => !m.isThinkingBubble);
          const lastMsg = noThink[noThink.length - 1];
          if (lastMsg && lastMsg.role === 'agent' && !lastMsg.isComplete) {
            const updated = [...noThink];
            updated[updated.length - 1] = { ...lastMsg, content: lastMsg.content + " " + msg.text };
            return updated;
          } else {
            return [...noThink, { id: Date.now(), role: 'agent', content: msg.text, language: 'hinglish', isComplete: false }];
          }
        });
        break;

      case 'AGENT_RESPONSE_START':
        setVoiceState('PROCESSING');
        break;

      case 'AGENT_RESPONSE_END':
        setVoiceState('IDLE');
        if (msg.full_text) {
          setMessages(prev => {
            const noThink = prev.filter(m => !m.isThinkingBubble);
            const lastMsg = noThink[noThink.length - 1];
            if (lastMsg && lastMsg.role === 'agent') {
              const updated = [...noThink];
              updated[updated.length - 1] = { ...lastMsg, content: msg.full_text, isComplete: true };
              return updated;
            } else {
              return [...noThink, { id: Date.now(), role: 'agent', content: msg.full_text, isComplete: true }];
            }
          });
        }
        break;

      case 'TOOL_RESULT_SPEAK':
        speak(msg.text, msg.language || 'hi-IN');
        break;

      case 'SHOW_BUDGET_PLAN':
        addMessage({
          role: 'cards',
          cardType: 'budget_plan',
          plans: msg.plans,
          destination: msg.destination,
        });
        break;

      case 'TURN_COMPLETE':
        setVoiceState('IDLE');
        setLiveTranscript('');
        break;

      case 'INTERRUPT_ACKNOWLEDGED':
        setVoiceState('IDLE');
        stopSpeaking();
        break;

      case 'ERROR_MESSAGE':
        addMessage({ role: 'agent', content: msg.text || 'Kuch problem aayi!', isError: true });
        speak(msg.text, 'hi-IN');
        setVoiceState('IDLE');
        break;

      default:
        break;
    }
  }, [addMessage, replaceOrAdd, speak, playPcmAudio, stopSpeaking]);

  // ── Connect WebSocket ─────────────────────────────────────────────────────
  const connectWs = useCallback(async () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const token = await getToken().catch(() => '');
    const url   = `${BACKEND_WS}/api/voice/ws/${sessionIdRef.current}${token ? `?token=${token}` : ''}`;
    const ws    = new WebSocket(url);

    ws.onopen = () => {
      console.log('[Voice WS] connected');
    };
    ws.onmessage = (ev) => {
      try { handleWsMessage(JSON.parse(ev.data)); }
      catch (e) { console.warn('[Voice WS] bad JSON', e); }
    };
    ws.onerror   = (e) => console.error('[Voice WS] error', e);
    ws.onclose   = () => {
      console.log('[Voice WS] closed');
      setIsWsConnected(false);
      wsRef.current = null;
    };

    wsRef.current = ws;
  }, [getToken, handleWsMessage]);

  // ── Start recording (Live Web Speech API) ─────────────────────────────────
  const startRecording = useCallback(async () => {
    try {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        throw new Error("Speech recognition not supported in this browser");
      }
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-IN'; // Indian English to force Hinglish script instead of pure Hindi Devanagari

        recognition.onresult = (event) => {
          let interimTranscript = '';
          let finalTranscript = '';

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              finalTranscript += event.results[i][0].transcript;
            } else {
              interimTranscript += event.results[i][0].transcript;
            }
          }

          if (interimTranscript) {
            setLiveTranscript(interimTranscript);
            setVoiceState('LISTENING');
            replaceOrAdd(m => m.isInterim, {
              role: 'user', content: interimTranscript, isInterim: true,
            });
          }

          if (finalTranscript) {
            setLiveTranscript('');
            replaceOrAdd(m => m.isInterim, {
              role: 'user', content: finalTranscript, isInterim: false,
            });
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: 'TEXT_INPUT', text: finalTranscript }));
            }
            // Optional: stop recognition here if we want a back-and-forth
            recognition.stop();
          }
        };

        recognition.onerror = (e) => console.error('Speech recognition error:', e.error);
        recognition.start();
        recognitionRef.current = recognition;
        setVoiceState('LISTENING');
    } catch (e) {
      console.error('Mic error:', e);
      addMessage({ role: 'agent', content: 'Microphone access denied. Please allow mic permission.', isError: true });
    }
  }, [addMessage, replaceOrAdd]);

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  // ── Handle voice orb START click ──────────────────────────────────────────
  const handleVoiceStart = useCallback(async () => {
    setIsVoiceMode(true);
    setIsChatActive(true);
    await connectWs();
    // Small delay to let WS connect before recording
    setTimeout(startRecording, 400);
  }, [connectWs, startRecording]);

  // ── Handle mic tap during active voice session ────────────────────────────
  const handleMicTap = useCallback(() => {
    if (voiceState === 'LISTENING') {
      stopRecording();
    } else if (voiceState === 'IDLE') {
      // Interrupt speaking if any
      stopSpeaking();
      startRecording();
    } else if (voiceState === 'SPEAKING') {
      stopSpeaking();
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'INTERRUPT' }));
      }
      setTimeout(startRecording, 300);
    }
  }, [voiceState, stopRecording, startRecording]);

  // ── End voice call ────────────────────────────────────────────────────────
  const handleEndCall = useCallback(() => {
    stopRecording();
    stopSpeaking();
    wsRef.current?.close();
    wsRef.current = null;
    setIsVoiceMode(false);
    setVoiceState('IDLE');
    setLiveTranscript('');
    setAgentSpeaking('');
  }, [stopRecording, stopSpeaking]);

  // ── Text chat submit ──────────────────────────────────────────────────────
  const abortControllerRef = useRef(null);

  const handleInputSubmit = useCallback(async (text, isVoice = false, file = null, isStop = false) => {
    const selectedFile = file;
    if (isStop) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setIsLoading?.(false);
      setMessages(prev => prev.filter(m => m.role !== 'thinking'));
      return;
    }

    if (isVoice) {
      setIsVoiceMode(true);
      setIsChatActive(true);
      await connectWs();
      setTimeout(startRecording, 400);
      return;
    }

    if (!text?.trim() && !selectedFile) return;
    
    // Auth limit check
    if (!user || user.id.startsWith("mock_")) {
      const queries = parseInt(localStorage.getItem('freeQueries') || '0', 10);
      if (queries >= 2) {
        navigate('/auth?mode=signup');
        return;
      }
      localStorage.setItem('freeQueries', (queries + 1).toString());
    }

    setIsChatActive(true);
    
    // Create an optimistic trip ID if one doesn't exist
    if (!tripStateRef.current.trip_id) {
       tripStateRef.current.trip_id = '00000000-0000-0000-0000-000000000000'; // Or rely on backend to assign one. But for uploads, let's wait until we have a real trip, or show a thinking message.
    }

    let currentTripId = tripStateRef.current.trip_id;

    if (selectedFile) {
        setMessages(prev => [...prev, { id: 'tools', role: 'tool_steps', steps: [{ message: `Uploading ${selectedFile.name}...`, status: 'running' }] }]);
        try {
            const formData = new FormData();
            formData.append('file', selectedFile);
            formData.append('trip_id', currentTripId || sessionIdRef.current);
            formData.append('user_id', user?.id || 'guest');
            
            const upRes = await fetch(`${BACKEND_API}/upload`, { method: 'POST', body: formData });
            if (!upRes.ok) throw new Error("Upload failed");
            
            setMessages(prev => {
                const noTools = prev.filter(m => m.role !== 'tool_steps');
                return [...noTools, { id: Date.now(), role: 'tool_steps', steps: [{ message: `Parsed ${selectedFile.name} successfully!`, status: 'done' }] }];
            });
        } catch (e) {
            console.error(e);
            setMessages(prev => {
                const noTools = prev.filter(m => m.role !== 'tool_steps');
                return [...noTools, { id: Date.now(), role: 'agent', content: `Sorry, could not upload ${selectedFile.name}.`, isError: true }];
            });
        }
        if (!text?.trim()) return; // If only file was submitted, stop here.
    }

    // If WS open and voice mode, send text via WS
    if (isVoiceMode && wsRef.current?.readyState === WebSocket.OPEN) {
      addMessage({ role: 'user', content: text });
      wsRef.current.send(JSON.stringify({ type: 'TEXT_INPUT', text }));
      return;
    }

    // Text chat via HTTP SSE
    const userMsg = { id: Date.now(), role: 'user', content: text };
    setMessages(prev => [...prev, userMsg]);

    const thinkingId = `thinking-${Date.now()}`;
    setMessages(prev => [...prev, { id: thinkingId, role: 'thinking', isThinkingBubble: true }]);

    try {
      const token = await getToken().catch(() => '');
      const conversationHistory = messages.map(m => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.content || '',
      })).filter(m => m.content);

      const response = await fetch(`${BACKEND_API}/chat`, {
        method: 'POST',
        signal: abortControllerRef.current?.signal,
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        body: JSON.stringify({
          message: text,
          user_id: user?.id || 'guest',
          session_id: sessionIdRef.current,
          trip_id: tripStateRef.current.trip_id || null,
          current_state: tripStateRef.current,
          conversation_history: conversationHistory,
          language: 'hi',
          language_confidence: 0.85,
          is_code_mixed: true,
        }),
      });

      if (!response.ok) throw new Error(`Backend error: ${response.status}`);

      const reader  = response.body.getReader();
      const decoder = new TextDecoder();
      let agentReply = '';
      let toolSteps  = [];

      // Remove thinking bubble
      setMessages(prev => prev.filter(m => m.id !== thinkingId));

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const lines = decoder.decode(value).split('\n').filter(Boolean);
        for (const line of lines) {
          try {
            const event = JSON.parse(line);
            switch (event.type) {

              case 'tool_step':
                toolSteps = [...toolSteps, { message: event.message, status: event.status }];
                setMessages(prev => {
                  const noTools = prev.filter(m => m.role !== 'tool_steps');
                  return [...noTools, { id: 'tools', role: 'tool_steps', steps: toolSteps }];
                });
                break;

              case 'state_sync':
                tripStateRef.current = {
                  ...event.updated_state,
                  trip_id: event.trip_id || event.updated_state?.trip_id || tripStateRef.current.trip_id,
                };
                break;

              case 'message':
              case 'knowledge_message': {
                agentReply = event.content;
                setMessages(prev => {
                  const noTools = prev.filter(m => m.role !== 'tool_steps');
                  return [...noTools, {
                    id: Date.now(),
                    role: event.type === 'knowledge_message' ? 'knowledge' : 'agent',
                    content: agentReply,
                    language: event.language,
                    webSources: event.web_sources || [],
                  }];
                });
                break;
              }

              case 'destination_cards':
                setMessages(prev => {
                  const noTools = prev.filter(m => m.role !== 'tool_steps');
                  if (agentReply) return noTools;  // Cards come with a message already
                  return [...noTools, {
                    id: Date.now(),
                    role: 'cards',
                    cardType: 'destination',
                    destination: event.destination,
                    cards: event.cards,
                  }];
                });
                // Attach cards to the last agent message if present
                if (agentReply) {
                  setMessages(prev => {
                    const idx = prev.findLastIndex(m => m.role === 'agent');
                    if (idx === -1) return prev;
                    const next = [...prev];
                    next[idx] = { ...next[idx], destinationCards: event.cards, destination: event.destination };
                    return next;
                  });
                }
                break;

              case 'agent_candidates':
                setMessages(prev => {
                  const noTools = prev.filter(m => m.role !== 'tool_steps');
                  return [...noTools, {
                    id: Date.now(),
                    role: 'cards',
                    cardType: 'travel',
                    flights: event.flights || [],
                    trains: event.trains || [],
                    hotels: event.hotels || [],
                  }];
                });
                break;

              case 'plans':
                setMessages(prev => {
                  const noTools = prev.filter(m => m.role !== 'tool_steps');
                  return [...noTools, {
                    id: Date.now(),
                    role: 'agent',
                    content: agentReply || 'Yeh rahi aapke liye best travel plans!',
                    plans: event.data,
                  }];
                });
                break;

              case 'itinerary':
                setMessages(prev => [...prev.filter(m => m.role !== 'tool_steps'), {
                  id: Date.now(),
                  role: 'cards',
                  cardType: 'itinerary',
                  itinerary: event.data,
                }]);
                break;

              case 'itinerary_pdf': {
                // Auto-trigger download and also mark the itinerary card with PDF ready
                const b64 = event.pdf_base64;
                const filename = event.filename || 'itinerary.pdf';
                if (b64) {
                  const bytes = atob(b64);
                  const arr   = new Uint8Array(bytes.length);
                  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
                  const blob = new Blob([arr], { type: 'application/pdf' });
                  const url  = URL.createObjectURL(blob);
                  const a    = document.createElement('a');
                  a.href     = url;
                  a.download = filename;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                }
                // Update the most recent itinerary card with pdfReady flag
                setMessages(prev => {
                  const idx = prev.findLastIndex(m => m.role === 'cards' && m.cardType === 'itinerary');
                  if (idx === -1) return prev;
                  const next = [...prev];
                  next[idx] = { ...next[idx], pdfReady: true, pdfFilename: filename };
                  return next;
                });
                break;
              }

              case 'weather_message':
                setMessages(prev => [...prev.filter(m => m.role !== 'tool_steps'), {
                  id: Date.now(),
                  role: 'agent',
                  content: event.content,
                  weatherData: event.data,
                }]);
                break;

              case 'panorama_view':
                setMessages(prev => prev.filter(m => m.role !== 'tool_steps'));
                setActivePanorama({
                  scene: event.scene,
                  narration: event.narration,
                  relatedScenes: event.related_scenes || [],
                  quickActions: event.quick_actions || [],
                });
                activePanoramaRef.current = true;
                break;

              default:
                break;

            }
          } catch (_) { /* skip malformed */ }
        }
      }

      if (!agentReply) {
        setMessages(prev => [...prev.filter(m => m.role !== 'tool_steps'), {
          id: Date.now(),
          role: 'agent',
          content: 'Main yahan hoon aapki madad ke liye! Kahan jaana chahte hain? 😊',
        }]);
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        console.log('Chat generation stopped by user.');
        return;
      }
      console.error('Chat error:', err);
      setMessages(prev => [...prev.filter(m => m.role !== 'tool_steps'), {
        id: Date.now(),
        role: 'agent',
        content: `Connection error — please check if the backend is running. (${err.message})`,
        isError: true,
      }]);
    } finally {
      setIsLoading?.(false);
    }
  }, [user, getToken, messages, addMessage, isVoiceMode, connectWs, startRecording]);

  // ── Sidebar search results → inject into chat ─────────────────────────────
  const handleSearchResults = useCallback((type, results) => {
    addMessage({
      role: 'cards',
      cardType: type === 'flights' ? 'travel' : type === 'stays' ? 'hotels' : 'travel',
      flights: type === 'flights' ? results : [],
      trains:  type === 'trains'  ? results : [],
      hotels:  type === 'stays'   ? results : [],
    });
  }, [addMessage]);

  // ── Download itinerary ────────────────────────────────────────────────────
  const handleDownloadItinerary = useCallback((itinerary) => {
    const blob = new Blob([JSON.stringify(itinerary, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `${itinerary?.destination || 'itinerary'}_trip_plan.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  // ── Render a single chat message ───────────────────────────────────────────

  const renderMessage = (msg) => {
    const key = msg.id || Math.random();

    // Tool steps
    if (msg.role === 'tool_steps') {
      return <ChatMessage key={key} msg={msg} animate={false} />;
    }

    // Thinking
    if (msg.role === 'thinking') {
      return <ChatMessage key={key} msg={msg} />;
    }

    // User message
    if (msg.role === 'user') {
      return <ChatMessage key={key} msg={msg} onEdit={setEditInputValue} />;
    }

    // Card row — handled specially (not via ChatMessage)
    if (msg.role === 'cards') {
      if (msg.cardType === 'destination' && msg.cards?.length) {
        return (
          <motion.div key={key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="self-start w-full">
            <RowLabel icon={MapPin}>{msg.destination} — Places to explore</RowLabel>
            <div className="ml-11 flex gap-3 overflow-x-auto pb-3 pt-1 scrollbar-hide">
              {msg.cards.map((card, i) => <PlaceCard key={i} card={card} />)}
            </div>
          </motion.div>
        );
      }

      if (msg.cardType === 'travel') {
        const flights = msg.flights || [];
        const trains  = msg.trains  || [];
        const hotels  = msg.hotels  || [];
        return (
          <motion.div key={key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="self-start w-full max-w-[620px] space-y-5">
            {flights.length > 0 && (
              <div>
                <RowLabel icon={Plane}>Flights</RowLabel>
                <div className="ml-11 space-y-2.5">
                  {flights.slice(0, 3).map(c => <FlightCard key={c.id} candidate={c} onSelect={() => {}} />)}
                </div>
              </div>
            )}
            {trains.length > 0 && (
              <div>
                <RowLabel icon={Train} tint="text-peacock-700 bg-peacock-500/10">Trains</RowLabel>
                <div className="ml-11 space-y-2.5">
                  {trains.slice(0, 3).map(c => <TrainCard key={c.id} candidate={c} onSelect={() => {}} />)}
                </div>
              </div>
            )}
            {hotels.length > 0 && (
              <div>
                <RowLabel icon={Building2} tint="text-rani-600 bg-rani-500/10">Stays</RowLabel>
                <div className="ml-11 flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                  {hotels.slice(0, 4).map((h, i) => <HotelCard key={i} hotel={h} />)}
                </div>
              </div>
            )}
          </motion.div>
        );
      }

      if (msg.cardType === 'hotels' && msg.hotels?.length) {
        return (
          <motion.div key={key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="self-start w-full">
            <RowLabel icon={Building2} tint="text-rani-600 bg-rani-500/10">Hotels in {msg.destination}</RowLabel>
            <div className="ml-11 flex gap-3 overflow-x-auto pb-3 pt-1 scrollbar-hide">
              {msg.hotels.map((h, i) => <HotelCard key={i} hotel={h} />)}
            </div>
          </motion.div>
        );
      }

      if (msg.cardType === 'itinerary' && msg.itinerary) {
        return (
          <motion.div key={key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="self-start w-full pl-11">
            <ItineraryView
              itinerary={msg.itinerary}
              onDownload={() => handleDownloadItinerary(msg.itinerary)}
            />
            <div className="flex gap-2 mt-4 flex-wrap">
              <QuickChip label="Hotels dikhao 🏨" onClick={() => handleInputSubmit(`${msg.itinerary?.destination || ''} mein hotels dikhao budget ke hisab se`)} />
              <QuickChip label="Flights dikhao ✈️" onClick={() => handleInputSubmit(`Delhi se ${msg.itinerary?.destination || ''} flights dikhao`)} />
              <QuickChip label="PDF Download 📥"   onClick={() => handleDownloadItinerary(msg.itinerary)} />
            </div>
          </motion.div>
        );
      }

      return null;
    }

    // Agent / knowledge message — use rich ChatMessage component
    return (
      <ChatMessage
        key={key}
        msg={{
          ...msg,
          role: msg.role === 'knowledge' ? 'knowledge' : 'agent',
          webSources: msg.webSources || [],
        }}
        animate={true}
      />
    );
  };

  const promptChips = [
    { icon: <MapPin size={13} className="text-white" />, tag: 'Plan', text: 'Plan 5 days in Kerala under ₹30k', image: IMG.keralaHouseboat(600) },
    { icon: <Plane size={13} className="text-white" />, tag: 'Flights', text: 'Flights Delhi to Leh in June', image: IMG.ladakhRoad(600) },
    { icon: <Rotate3d size={13} className="text-white" />, tag: '360° Tour', text: 'Taj Mahal ka 360° view dikhao', image: IMG.tajReflection(600) },
    { icon: <Building2 size={13} className="text-white" />, tag: 'Stays', text: 'Hotels near the Taj under ₹4,000', image: IMG.tajArch(600) },
    { icon: <Compass size={13} className="text-white" />, tag: 'Discover', text: 'Kerala ke hidden gems dikhao', image: IMG.keralaCanal(600) },
  ];

  const EmptyStateGrid = () => (
    <div className="grid w-full max-w-5xl grid-cols-2 gap-3 px-4 sm:grid-cols-3 lg:grid-cols-5">
      {promptChips.map(({ icon, tag, text, image }, i) => (
        <motion.button
          key={text}
          onClick={() => handleInputSubmit(text)}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 + i * 0.07, type: 'spring', stiffness: 260, damping: 24 }}
          whileHover={{ y: -8 }}
          whileTap={{ scale: 0.97 }}
          className={`group relative flex h-[170px] flex-col overflow-hidden rounded-[22px] text-left shadow-card ring-1 ring-ink-900/5 transition-shadow duration-300 hover:shadow-lift ${i === 4 ? 'hidden lg:flex' : ''}`}
        >
          <img src={image} alt={tag} className="absolute inset-0 h-full w-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-110" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-950/95 via-ink-950/35 to-ink-950/5" />
          <div className="relative z-10 flex h-full flex-col justify-between p-3.5">
            <div className="flex items-center gap-1.5 self-start rounded-full border border-white/15 bg-white/15 px-2.5 py-1 backdrop-blur-md">
              {icon}
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-white">{tag}</span>
            </div>
            <div className="flex items-end justify-between gap-2">
              <span className="font-display text-[16px] font-normal leading-snug text-white drop-shadow-md">{text}</span>
              <span className="mb-0.5 flex h-7 w-7 shrink-0 translate-y-2 items-center justify-center rounded-full bg-white text-ink-900 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                <ArrowUpRight size={14} />
              </span>
            </div>
          </div>
        </motion.button>
      ))}
    </div>
  );

  const firstName = (user?.firstName || 'Guest').split(' ')[0];

  // ──────────────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-screen w-full overflow-hidden bg-ink-950 p-2.5 font-sans">

      {/* ── Left Sidebar ────────────────────────────────────────────────── */}
      <motion.div
        className="relative z-50 mr-2.5 flex h-full flex-col justify-between overflow-hidden rounded-[24px] py-5"
        style={{ background: 'linear-gradient(180deg, #121A3A 0%, #0A1029 60%, #05081A 100%)' }}
        initial={{ width: 68 }}
        animate={{ width: isSidebarOpen ? 264 : 68 }}
        onMouseEnter={() => setIsSidebarOpen(true)}
        onMouseLeave={() => setIsSidebarOpen(false)}
        transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
      >
        <div className="bg-jaali-light pointer-events-none absolute inset-0 opacity-60" />
        <div className="pointer-events-none absolute -left-10 top-10 h-40 w-40 rounded-full bg-saffron-500/20 blur-3xl" />

        <div className="relative flex min-h-0 flex-1 flex-col gap-6">
          {/* Logo */}
          <div 
            onClick={() => navigate('/')}
            className="flex h-[36px] cursor-pointer items-center gap-3 px-[16px] transition-opacity hover:opacity-90"
            title="Home"
          >
            <LogoMark size={36} className="shrink-0" />
            <AnimatePresence>
              {isSidebarOpen && (
                <motion.span initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}
                  className="whitespace-nowrap font-display text-[19px] font-semibold tracking-tight text-white">
                  Nura<span className="text-gradient-saffron">Travel</span>
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          {/* Nav items */}
          <div className="mt-2 flex min-h-0 flex-1 flex-col gap-1.5 px-[11px]">
            <SidebarItem icon={<MessageSquarePlus size={19} strokeWidth={2}/>} label="New conversation" isOpen={isSidebarOpen} accent
              onClick={() => { setIsChatActive(false); setIsVoiceMode(false); setActiveRightPanel(null); setMessages([]); tripStateRef.current = {}; }} />
            <div className="mx-2 my-2.5 h-px bg-white/[0.08]" />
            <SidebarItem icon={<Plane      size={19} strokeWidth={2}/>} label="Flights" isOpen={isSidebarOpen}
              active={activeRightPanel === 'flights'} onClick={() => { setIsChatActive(true); setActiveRightPanel('flights'); }} />
            <SidebarItem icon={<Building2  size={19} strokeWidth={2}/>} label="Stays"   isOpen={isSidebarOpen}
              active={activeRightPanel === 'stays'}   onClick={() => { setIsChatActive(true); setActiveRightPanel('stays'); }} />
            <SidebarItem icon={<Train      size={19} strokeWidth={2}/>} label="Trains"  isOpen={isSidebarOpen}
              active={activeRightPanel === 'trains'}  onClick={() => { setIsChatActive(true); setActiveRightPanel('trains'); }} />

            {isSidebarOpen && historyThreads.length > 0 && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}
                className="mt-5 flex min-h-0 flex-col overflow-y-auto overflow-x-hidden scrollbar-hide">
                <span className="flex items-center gap-1.5 pb-2 pl-3 text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">
                  <History size={11} /> Recent trips
                </span>
                {historyThreads.map(t => (
                  <div
                    key={t.id}
                    onClick={() => loadThread(t.id)}
                    className={`group relative mx-0.5 flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-[13.5px] transition-colors hover:bg-white/[0.07] ${tripStateRef.current.trip_id === t.id ? 'bg-white/[0.08] text-white' : 'text-white/70'}`}
                  >
                    <div className="flex flex-1 items-center gap-2 truncate pr-4">
                      {t.is_pinned ? <Pin size={12} className="shrink-0 text-marigold-400" /> : <MapPin size={12} className="shrink-0 text-white/30" />}
                      <span className="truncate">{t.title || (t.destination ? `${t.source || 'Trip'} to ${t.destination}` : 'Unplanned Trip')}</span>
                    </div>
                    <button 
                      onClick={(e) => { e.stopPropagation(); setActiveHistoryMenu(activeHistoryMenu === t.id ? null : t.id); }}
                      className="rounded-md p-1 opacity-0 transition-opacity hover:bg-white/15 group-hover:opacity-100"
                    >
                      <MoreVertical size={14} className="text-white" />
                    </button>

                    <AnimatePresence>
                      {activeHistoryMenu === t.id && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9, y: -6 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.9, y: -6 }}
                          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                          style={{ originX: 1, originY: 0 }}
                          className="absolute right-2 top-9 z-50 flex w-36 flex-col overflow-hidden rounded-xl border border-ink-900/5 bg-white p-1 text-[13px] shadow-lift"
                        >
                          <button onClick={(e) => handlePinTrip(e, t.id, t.is_pinned)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-ink-700 transition-colors hover:bg-sand-100">
                            <Pin size={13} /> {t.is_pinned ? 'Unpin' : 'Pin'}
                          </button>
                          <button onClick={(e) => handleRenameTrip(e, t.id)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-ink-700 transition-colors hover:bg-sand-100">
                            <Pencil size={13} /> Rename
                          </button>
                          <button onClick={(e) => handleDeleteTrip(e, t.id)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-red-600 transition-colors hover:bg-red-50">
                            <Trash2 size={13} /> Delete
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ))}
              </motion.div>
            )}
          </div>
        </div>

        {/* User avatar / settings */}
        <div className="relative mb-1 px-[11px]">
          <div 
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex h-[46px] cursor-pointer items-center overflow-hidden rounded-[14px] px-[5px] transition-colors hover:bg-white/[0.07]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-peacock-300 to-peacock-700 text-[14px] font-bold text-ink-950 ring-2 ring-white/15">
              {firstName.charAt(0).toUpperCase()}
            </div>
            <AnimatePresence>
              {isSidebarOpen && (
                <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}
                  className="ml-3 flex flex-col overflow-hidden whitespace-nowrap pr-4">
                  <span className="truncate text-[14px] font-semibold leading-tight text-white">
                    {firstName}
                  </span>
                  <span className="text-[11px] leading-tight text-white/45">{user && !user.id?.startsWith?.('mock_') ? 'Account settings' : 'Guest · free tier'}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          
          {/* Dropdown Menu */}
          <AnimatePresence>
            {showProfileMenu && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.92, y: 8 }} 
                animate={{ opacity: 1, scale: 1, y: 0 }} 
                exit={{ opacity: 0, scale: 0.92, y: 8 }}
                transition={{ type: 'spring', stiffness: 450, damping: 30 }}
                style={{ originX: 0, originY: 1 }}
                className="absolute bottom-[calc(100%+8px)] left-2 z-50 w-[220px] overflow-hidden rounded-2xl border border-ink-900/5 bg-white/95 p-1.5 shadow-lift backdrop-blur-xl"
              >
                <div className="mb-1 border-b border-ink-900/5 px-3 py-2.5">
                  <div className="text-[13px] font-semibold text-ink-900">{firstName}</div>
                  <div className="truncate text-[11px] text-ink-400">{user?.primaryEmailAddress?.emailAddress || 'Not signed in'}</div>
                </div>
                <button 
                  onClick={async () => {
                    setShowProfileMenu(false);
                    await supabase.auth.signOut();
                    navigate('/auth?mode=login');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium text-red-600 transition-all hover:bg-red-50 hover:text-red-700"
                >
                  <LogOut size={16} />
                  Sign Out
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* ── Main Area ───────────────────────────────────────────────────── */}
      <motion.div layout className="relative flex h-full flex-1 overflow-hidden rounded-[24px] bg-sand-100">
        <AnimatePresence mode="wait">
          {!isChatActive && !isVoiceMode ? (

            /* ── Landing / Inactive ──────────────────────────────────── */
            <motion.div key="inactive" initial={{ opacity: 0, scale: 0.985 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.985 }}
              className="relative flex h-full w-full flex-col overflow-hidden"
            >
              <div className="bg-jaali pointer-events-none absolute inset-0" />
              <motion.div className="pointer-events-none absolute -left-[10%] -top-[20%] h-[60%] w-[50%] rounded-full bg-marigold-400/25 blur-[110px]"
                animate={{ x: [0, 40, 0], y: [0, 30, 0] }} transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }} />
              <motion.div className="pointer-events-none absolute -bottom-[20%] -right-[10%] h-[60%] w-[50%] rounded-full bg-rani-400/20 blur-[120px]"
                animate={{ x: [0, -40, 0], y: [0, -20, 0] }} transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }} />
              <motion.div className="pointer-events-none absolute bottom-[10%] left-[20%] h-[40%] w-[35%] rounded-full bg-peacock-400/15 blur-[110px]"
                animate={{ x: [0, 30, 0] }} transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }} />

              {/* Top bar */}
              <div className="relative z-10 flex items-center justify-between px-6 py-5 md:px-10">
                <div className="glass-light flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12px] font-semibold text-ink-700 shadow-card">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-peacock-400 opacity-70" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-peacock-500" />
                  </span>
                  Nura is online
                </div>
                <button
                  onClick={() => handleInputSubmit('', true)}
                  className="group flex items-center gap-2 rounded-full bg-ink-900 py-2 pl-2 pr-4 text-[13px] font-semibold text-white shadow-lift transition-transform hover:-translate-y-0.5"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-peacock-300 to-peacock-600 text-ink-950">
                    <Headphones size={14} />
                  </span>
                  Start voice session
                  <VoiceBars bars={4} className="ml-1 h-3 text-peacock-300" />
                </button>
              </div>

              <div className="relative z-10 flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-[170px] pt-2">
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
                  className="eyebrow mb-4 text-saffron-600">
                  Namaste, {firstName} 🙏
                </motion.div>
                <motion.h1
                  initial={{ opacity: 0, y: 16, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
                  className="mb-4 text-center font-display text-[46px] font-light leading-none tracking-tight text-ink-900 md:text-[68px]"
                >
                  Where shall we <span className="italic text-gradient-saffron pr-2">go?</span>
                </motion.h1>
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}
                  className="mb-10 max-w-lg text-center text-[15.5px] leading-relaxed text-ink-500">
                  Itineraries, fares, stays and live 360° tours across India — ask in Hindi, Hinglish, or English.
                </motion.p>
                <EmptyStateGrid />
              </div>

              <div className="absolute bottom-8 left-1/2 z-20 w-full max-w-[720px] -translate-x-1/2 px-6">
                <AgentInput onSubmit={handleInputSubmit} placeholder="Kahan jaana hai? Trip plan karo…" />
                <p className="mt-3 text-center text-[11px] text-ink-400">Nura can make mistakes — double-check fares and timings before booking.</p>
              </div>
            </motion.div>

          ) : (

            /* ── Active (chat + optional voice panel) ────────────────── */
            <motion.div key="active" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="relative flex h-full w-full overflow-hidden"
            >
              <div className="bg-jaali pointer-events-none absolute inset-0 z-0" />
              <div className="pointer-events-none absolute -left-[10%] -top-[10%] z-0 h-[50%] w-[50%] rounded-full bg-marigold-400/15 blur-[120px]" />
              <div className="pointer-events-none absolute -bottom-[10%] -right-[10%] z-0 h-[50%] w-[50%] rounded-full bg-rani-400/10 blur-[120px]" />

              {/* Voice panel (left half) */}
              <AnimatePresence>
                {isVoiceMode && (
                  <motion.div
                    initial={{ width: 0, opacity: 0 }}
                    animate={{ width: '45%', opacity: 1 }}
                    exit={{ width: 0, opacity: 0 }}
                    transition={{ type: 'spring', bounce: 0, duration: 0.6 }}
                    className="relative z-10 flex h-full flex-col overflow-hidden"
                  >
                    <VoiceSphere
                      state={voiceState}
                      isConnected={isWsConnected}
                      reasoningState={reasoningState}
                      onStart={handleVoiceStart}
                      onEndCall={handleEndCall}
                    />

                    {/* Call controls */}
                    <div className="absolute bottom-10 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3">
                      {isWsConnected && (
                        <motion.button
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          whileTap={{ scale: 0.94 }}
                          onClick={handleMicTap}
                          className={`flex items-center gap-2.5 rounded-full py-3 pl-3 pr-5 text-[14px] font-semibold shadow-lift transition-colors ${
                            voiceState === 'LISTENING'
                              ? 'bg-rani-500 text-white'
                              : 'bg-white text-ink-900 hover:bg-sand-100'
                          }`}
                        >
                          <span className={`relative flex h-8 w-8 items-center justify-center rounded-full ${voiceState === 'LISTENING' ? 'bg-white/20' : 'bg-gradient-to-br from-peacock-300 to-peacock-600 text-ink-950'}`}>
                            {voiceState === 'LISTENING' && <span className="absolute inset-0 animate-ping-soft rounded-full bg-white/40" />}
                            {voiceState === 'LISTENING' ? <Square size={12} className="fill-current" /> : <Mic size={15} />}
                          </span>
                          {voiceState === 'LISTENING' ? 'Tap to stop' : voiceState === 'SPEAKING' ? 'Tap to interrupt' : 'Tap to speak'}
                        </motion.button>
                      )}
                      <motion.button
                        whileHover={{ scale: 1.06 }}
                        whileTap={{ scale: 0.92 }}
                        onClick={handleEndCall}
                        title="End voice session"
                        className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur transition-colors hover:bg-red-500"
                      >
                        <PhoneOff size={18} />
                      </motion.button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Chat workspace */}
              <div className={`relative z-10 flex h-full flex-col overflow-hidden transition-all duration-500 ${isVoiceMode ? 'w-[55%]' : 'flex-1'}`}>
                <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between border-b border-ink-900/[0.05] bg-sand-100/70 px-6 py-4 backdrop-blur-xl md:px-8">
                  <div className="flex items-center gap-3">
                    <div className="relative h-9 w-9 rounded-full bg-[radial-gradient(circle_at_30%_30%,#FFDB80,#FF8A3D_45%,#C02F65)] shadow-glow">
                      <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-sand-100 bg-peacock-500" />
                    </div>
                    <div>
                      <h2 className="font-display text-[19px] font-medium leading-tight tracking-tight text-ink-900">
                        {isVoiceMode ? 'Live conversation' : 'Travel workspace'}
                      </h2>
                      <div className="text-[11.5px] font-medium text-ink-400">
                        {isVoiceMode ? (isWsConnected ? 'Voice connected · transcript below' : 'Connecting voice…') : 'Nura · AI travel agent for India'}
                      </div>
                    </div>
                  </div>
                  {!isVoiceMode && (
                    <button
                      onClick={() => handleInputSubmit('', true)}
                      className="hidden items-center gap-2 rounded-full border border-peacock-500/25 bg-peacock-500/10 px-3.5 py-2 text-[12.5px] font-semibold text-peacock-700 transition-colors hover:bg-peacock-500 hover:text-white sm:flex"
                    >
                      <AudioLines size={15} /> Switch to voice
                    </button>
                  )}
                </div>

                {/* Messages */}
                <div className="w-full flex-1 overflow-y-auto px-4 scrollbar-hide">
                  <div className={`mx-auto flex min-h-full w-full max-w-4xl flex-col pb-4 pt-8 ${messages.length > 0 ? 'justify-start' : 'justify-center'}`}>
                    <div className="flex flex-col space-y-6">
                      {messages.length === 0 ? (
                        <div className="my-auto flex w-full flex-col items-center justify-center py-10">
                          <p className="mb-10 text-center font-display text-[28px] font-light tracking-tight text-ink-700">
                            Start talking or type your <span className="italic text-gradient-saffron">travel query…</span>
                          </p>
                          <EmptyStateGrid />
                        </div>
                      ) : (
                        messages.map(msg => renderMessage(msg))
                      )}
                      <div ref={chatBottomRef} className="h-4" />
                    </div>
                  </div>
                </div>

                {/* Input */}
                <div className="relative mx-auto mb-5 mt-2 w-full max-w-[720px] shrink-0 px-4">
                  <div className="pointer-events-none absolute -top-10 left-0 right-0 h-10 bg-gradient-to-t from-sand-100 to-transparent" />
                  <AgentInput onSubmit={(val, ...args) => { setEditInputValue(''); handleInputSubmit(val, ...args); }} initialValue={editInputValue} placeholder={isVoiceMode ? 'Type a message or tap mic…' : 'Reply to Nura…'} />
                </div>
              </div>

              {/* Right sidebar panel */}
              <AnimatePresence>
                {activeRightPanel && !isVoiceMode && (
                  <motion.div
                    initial={{ width: 0, opacity: 0, x: 40 }} animate={{ width: 380, opacity: 1, x: 0 }} exit={{ width: 0, opacity: 0, x: 40 }}
                    transition={{ type: 'spring', bounce: 0, duration: 0.5 }}
                    className="relative z-20 my-3 mr-3 flex h-[calc(100%-1.5rem)] shrink-0 flex-col overflow-hidden rounded-[22px] border border-white bg-white/80 shadow-lift backdrop-blur-xl"
                  >
                    <RightSidebarPanel type={activeRightPanel} onClose={() => setActiveRightPanel(null)} onSearchResults={handleSearchResults} />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* ── Immersive Panorama Overlay ────────────────────────────────────── */}
      <AnimatePresence>
        {activePanorama && (
          <PanoramaPanel
            scene={activePanorama.scene}
            narration={activePanorama.narration}
            relatedScenes={activePanorama.relatedScenes}
            quickActions={activePanorama.quickActions}
            onClose={() => setActivePanorama(null)}
            onSendMessage={(msg) => {
              setActivePanorama(null);
              handleInputSubmit(msg);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
