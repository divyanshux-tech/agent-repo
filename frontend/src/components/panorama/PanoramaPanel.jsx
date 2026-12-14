/**
 * PanoramaPanel — Full-screen immersive 360° tour overlay
 *
 * Features:
 *   - Full-screen Pannellum 360° viewer (70% of screen)
 *   - Agent narration strip with typewriter text + TTS toggle
 *   - Related scenes thumbnail carousel for one-click navigation
 *   - Hotspot navigation (clicking scene hotspot → loads new scene)
 *   - Quick action chips: train booking, hotels, deeper info, food
 *   - Scene gallery with category badges
 *   - Smooth open/close portal animation
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, ChevronRight, Volume2, VolumeX,
  MapPin, Star, Compass, Headphones,
} from 'lucide-react';
import PanoramaViewer from './PanoramaViewer';
import { VoiceBars } from '../fx/Motion';

const CATEGORY_COLORS = {
  ghats:        { bg: '#1e3a5f', accent: '#60a5fa', icon: '🌊' },
  temples:      { bg: '#3d1f00', accent: '#f59e0b', icon: '🛕' },
  monuments:    { bg: '#1a1a2e', accent: '#a78bfa', icon: '🏛️' },
  palaces:      { bg: '#2d1b4e', accent: '#c084fc', icon: '🏰' },
  forts:        { bg: '#1f2d1a', accent: '#4ade80', icon: '🏯' },
  beaches:      { bg: '#0f2a3f', accent: '#38bdf8', icon: '🏖️' },
  mountains:    { bg: '#1a2a1a', accent: '#86efac', icon: '🏔️' },
  nature:       { bg: '#0f2a1a', accent: '#34d399', icon: '🌿' },
  cultural:     { bg: '#2a1a0f', accent: '#fb923c', icon: '🎭' },
  desert:       { bg: '#2a1a00', accent: '#fbbf24', icon: '🏜️' },
  hill_stations:{ bg: '#0f1f2a', accent: '#7dd3fc', icon: '⛰️' },
};

function getCatStyle(category) {
  return CATEGORY_COLORS[category] || { bg: '#1a1a2a', accent: '#ff4d79', icon: '📍' };
}

export default function PanoramaPanel({ scene, narration, relatedScenes = [], quickActions = [], onClose, onSendMessage }) {
  const [currentScene,   setCurrentScene]   = useState(scene);
  const [currentNarr,    setCurrentNarr]    = useState(narration || '');
  const [currentRelated, setCurrentRelated] = useState(relatedScenes);
  const [ttsEnabled,     setTtsEnabled]     = useState(true);
  const [displayedText,  setDisplayedText]  = useState('');
  const [infoHotspot,    setInfoHotspot]    = useState(null);
  const [galleryIdx,     setGalleryIdx]     = useState(0);
  const [transitioning,  setTransitioning]  = useState(false);
  const typewriterRef = useRef(null);
  const speechRef     = useRef(null);

  const catStyle = getCatStyle(currentScene?.category);

  // ── Typewriter narration ──────────────────────────────────────────────────
  useEffect(() => {
    if (!currentNarr) return;
    setDisplayedText('');
    if (typewriterRef.current) clearInterval(typewriterRef.current);

    let i = 0;
    const text = currentNarr;
    typewriterRef.current = setInterval(() => {
      setDisplayedText(text.slice(0, i + 1));
      i++;
      if (i >= text.length) clearInterval(typewriterRef.current);
    }, 18);

    return () => clearInterval(typewriterRef.current);
  }, [currentNarr]);

  // ── TTS narration (Native Edge TTS Backend) ────────────────────────────────
  useEffect(() => {
    if (!ttsEnabled || !currentNarr) return;

    if (speechRef.current) {
      speechRef.current.pause();
      speechRef.current.currentTime = 0;
    }

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000';
    const audioUrl = `${apiUrl}/api/voice/tts?text=${encodeURIComponent(currentNarr)}&lang=hi-IN`;
    
    const audio = new Audio(audioUrl);
    speechRef.current = audio;
    
    audio.play().catch(e => console.error("Panorama TTS play failed:", e));

    return () => {
      if (speechRef.current) {
        speechRef.current.pause();
        speechRef.current.currentTime = 0;
      }
    };
  }, [currentNarr, ttsEnabled]);

  // ── Scene transition (via hotspot or gallery click) ───────────────────────
  const navigateToScene = useCallback(async (newSceneId) => {
    if (transitioning) return;
    setTransitioning(true);
    window.speechSynthesis.cancel();

    try {
      const resp = await fetch(`/api/panorama/scene/${newSceneId}`);
      if (!resp.ok) throw new Error('fetch failed');
      const data = await resp.json();
      setCurrentScene(data.scene);
      setCurrentNarr(data.narration || '');
      setCurrentRelated(data.related_scenes || []);
      setInfoHotspot(null);
    } catch {
      // Fallback: just update from relatedScenes local data
      const local = currentRelated.find(s => s.id === newSceneId);
      if (local) setCurrentScene(local);
    }
    setTransitioning(false);
  }, [transitioning, currentRelated]);

  const handleHotspotClick = useCallback((hs) => {
    if (hs.type === 'scene' && hs.scene_id) {
      navigateToScene(hs.scene_id);
    } else if (hs.type === 'info') {
      setInfoHotspot(hs);
    }
  }, [navigateToScene]);

  const handleQuickAction = (query) => {
    if (onSendMessage) onSendMessage(query);
  };

  const galleryScenes = currentRelated;
  const canPrevGallery = galleryIdx > 0;
  const canNextGallery = galleryIdx < galleryScenes.length - 3;

  return (
    <motion.div
      initial={{ clipPath: 'circle(0% at 50% 50%)', opacity: 0.6 }}
      animate={{ clipPath: 'circle(150% at 50% 50%)', opacity: 1 }}
      exit={{ clipPath: 'circle(0% at 50% 50%)', opacity: 0 }}
      transition={{ duration: 0.8, ease: [0.65, 0, 0.35, 1] }}
      className="fixed inset-0 z-[1000] flex flex-col bg-ink-950 font-sans text-white"
    >
      {/* ── 360° Viewer (full bleed) ─────────────────────────────────── */}
      <div className="absolute inset-0">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentScene?.id}
            initial={{ opacity: 0, scale: 1.04, filter: 'blur(8px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.98, filter: 'blur(8px)' }}
            transition={{ duration: 0.6 }}
            className="h-full w-full"
          >
            <PanoramaViewer
              imageUrl={currentScene?.panorama_url}
              hotspots={currentScene?.hotspots || []}
              haov={currentScene?.haov || 360}
              vaov={currentScene?.vaov || 160}
              autoRotate={true}
              onHotspotClick={handleHotspotClick}
            />
          </motion.div>
        </AnimatePresence>

        {/* Cinematic vignette */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(5,8,26,0.7)_100%)]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-ink-950/80 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink-950/70 to-transparent" />
      </div>

      {/* ── Top HUD ──────────────────────────────────────────────────── */}
      <div className="pointer-events-none relative z-10 flex items-start justify-between gap-4 p-4 md:p-5">
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="glass-dark pointer-events-auto flex items-center gap-3 rounded-2xl py-2.5 pl-2.5 pr-4"
        >
          <span
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[22px]"
            style={{ background: `linear-gradient(135deg, ${catStyle.accent}33, ${catStyle.bg})` }}
          >
            {catStyle.icon}
          </span>
          <div>
            <h2 className="font-display text-[20px] font-medium leading-tight">{currentScene?.name}</h2>
            <p className="flex items-center gap-1 text-[12px]" style={{ color: catStyle.accent }}>
              <MapPin size={11} />
              {currentScene?.city}, {currentScene?.state}
              <span className="ml-2 rounded-full px-2 py-px text-[10px] font-semibold capitalize" style={{ background: `${catStyle.accent}22` }}>
                {currentScene?.category?.replace('_', ' ')}
              </span>
            </p>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="pointer-events-auto flex items-center gap-2"
        >
          <span className="hidden items-center gap-1.5 rounded-full bg-rani-500 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] shadow-[0_0_20px_rgba(224,69,123,0.5)] sm:flex">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Live 360°
          </span>
          {/* TTS toggle */}
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => { setTtsEnabled(p => !p); if (ttsEnabled) window.speechSynthesis.cancel(); }}
            className={`glass-dark flex h-10 w-10 items-center justify-center rounded-full transition-colors ${ttsEnabled ? 'text-peacock-300' : 'text-white/50'}`}
            title={ttsEnabled ? 'Mute tour guide' : 'Unmute tour guide'}
          >
            {ttsEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </motion.button>

          {/* Close */}
          <motion.button
            whileHover={{ rotate: 90 }}
            whileTap={{ scale: 0.9 }}
            onClick={onClose}
            className="glass-dark flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-rani-500"
            title="Close tour"
          >
            <X size={17} />
          </motion.button>
        </motion.div>
      </div>

      {/* ── Main overlay area ────────────────────────────────────────── */}
      <div className="pointer-events-none relative z-10 flex flex-1 overflow-hidden px-4 pb-4 md:px-5 md:pb-5">
        <div className="relative flex-1">
          {/* Transitioning overlay */}
          <AnimatePresence>
            {transitioning && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="absolute inset-0 z-[5] flex items-center justify-center"
              >
                <div className="glass-dark flex flex-col items-center rounded-3xl px-8 py-6 text-center">
                  <div className="relative mb-3 h-12 w-12">
                    <span className="absolute inset-0 animate-spin rounded-full border-2 border-white/10 border-t-marigold-400" />
                    <Compass size={20} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-marigold-400" />
                  </div>
                  <p className="text-[13px] text-white/85">Ek second… wahan pahuncha rahi hoon 🌐</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Info hotspot popup */}
          <AnimatePresence>
            {infoHotspot && (
              <motion.div
                initial={{ opacity: 0, y: 16, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className="glass-dark pointer-events-auto absolute bottom-16 left-1/2 z-20 w-[min(380px,90%)] -translate-x-1/2 rounded-2xl p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-marigold-400 text-ink-950"><Star size={13} /></span>
                    <p className="text-[13.5px] leading-relaxed text-white/90">
                      {infoHotspot.info || infoHotspot.text}
                    </p>
                  </div>
                  <button
                    onClick={() => setInfoHotspot(null)}
                    className="rounded-full p-1 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <X size={14} />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Compass hint ─────────────────────────────────────────── */}
          <div className="absolute bottom-0 left-0 hidden items-center gap-2 rounded-full bg-ink-950/40 px-3 py-1.5 text-[11px] text-white/60 backdrop-blur md:flex">
            <Compass size={12} className="animate-spin-slow text-marigold-400" />
            Drag to explore · Scroll to zoom · Click hotspots to navigate
          </div>
        </div>

        {/* ── Right Sidebar (floating glass) ─────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.55, type: 'spring', stiffness: 200, damping: 26 }}
          className="glass-dark pointer-events-auto ml-4 flex w-[300px] shrink-0 flex-col overflow-hidden rounded-[24px] max-md:hidden"
        >
          {/* Narration strip */}
          <div
            className="shrink-0 border-b border-white/[0.06] p-4"
            style={{ background: `linear-gradient(160deg, ${catStyle.accent}1f, transparent 70%)` }}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-peacock-300 to-peacock-600 shadow-glow-teal">
                  {ttsEnabled && <span className="absolute -inset-1 animate-ping-soft rounded-full bg-peacock-400/40" />}
                  <Headphones size={15} className="relative text-ink-950" />
                </span>
                <div>
                  <div className="text-[13px] font-semibold">Nura</div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-peacock-300">Tour guide</div>
                </div>
              </div>
              <VoiceBars bars={5} active={ttsEnabled} className="h-4 text-peacock-300" />
            </div>
            <p className="min-h-[72px] text-[13px] leading-[1.7] text-white/85">
              {displayedText || <span className="text-white/40">Narration loading…</span>}
              {displayedText && displayedText.length < currentNarr.length && (
                <span className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-[2px] animate-pulse bg-peacock-300" />
              )}
            </p>
          </div>

          {/* Quick action chips */}
          {quickActions.length > 0 && (
            <div className="shrink-0 border-b border-white/[0.06] p-4">
              <p className="mb-2.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white/40">Quick actions</p>
              <div className="flex flex-col gap-1.5">
                {quickActions.map((qa, i) => (
                  <motion.button
                    key={i}
                    whileHover={{ x: 3 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => handleQuickAction(qa.query)}
                    className="group flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 py-2.5 text-left text-[12.5px] text-white/80 transition-colors hover:border-marigold-400/40 hover:bg-marigold-400/10 hover:text-marigold-300"
                  >
                    {qa.label}
                    <ChevronRight size={13} className="opacity-40 transition-opacity group-hover:opacity-100" />
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          {/* Related scenes */}
          {galleryScenes.length > 0 && (
            <div className="flex-1 overflow-y-auto p-4 scrollbar-hide">
              <p className="mb-2.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white/40">Nearby places</p>
              <div className="flex flex-col gap-2">
                {galleryScenes.map(rs => {
                  const rs_style = getCatStyle(rs.category);
                  return (
                    <motion.button
                      key={rs.id}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => navigateToScene(rs.id)}
                      className="group flex items-stretch overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.03] p-0 text-left transition-colors hover:border-white/20 hover:bg-white/[0.07]"
                    >
                      {/* Thumbnail */}
                      <div
                        className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden text-[22px]"
                        style={{ background: rs_style.bg }}
                      >
                        {rs.preview_url
                          ? <img src={rs.preview_url} alt={rs.name} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" onError={e => e.target.style.display='none'} />
                          : rs_style.icon}
                      </div>
                      <div className="flex-1 px-3 py-2.5">
                        <p className="text-[12.5px] font-semibold leading-tight text-white">{rs.name}</p>
                        <p className="mt-0.5 text-[10.5px]" style={{ color: rs_style.accent }}>{rs.city}</p>
                      </div>
                      <div className="flex items-center pr-2.5">
                        <ChevronRight size={14} className="text-white/30 transition-transform group-hover:translate-x-0.5 group-hover:text-white/70" />
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </motion.div>
  );
}
