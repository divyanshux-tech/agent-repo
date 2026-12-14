/**
 * ChatMessage — Rich renderer for all message types
 *
 * Supports:
 *  - role=user     : right-aligned bubble
 *  - role=agent    : left-aligned bubble with markdown rendering
 *  - role=thinking : animated dots with optional text
 *  - role=tool_steps: progress steps list
 *  - role=cards    : (handled by NuraAgentDashboard, not here)
 *
 * Markdown rendering:
 *  - **bold** → <strong>
 *  - _italic_ → <em>
 *  - • / - / * bullet list items
 *  - numbered 1. 2. lists
 *  - `code` → inline code
 *  - ₹ amounts highlighted in green
 */
import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Globe, ExternalLink, Copy, ThumbsUp, ThumbsDown, Edit, Check, BookOpen, AlertTriangle } from 'lucide-react';

// ── Typewriter hook ──────────────────────────────────────────────────────────
function useTypewriter(text, speed = 18, enabled = true) {
  const [displayed, setDisplayed] = useState(enabled ? '' : text);
  const idx = useRef(0);

  useEffect(() => {
    if (!enabled) { setDisplayed(text); return; }
    idx.current = 0;
    setDisplayed('');
    const iv = setInterval(() => {
      idx.current += 1;
      setDisplayed(text.slice(0, idx.current));
      if (idx.current >= text.length) clearInterval(iv);
    }, speed);
    return () => clearInterval(iv);
  }, [text, speed, enabled]);

  return displayed;
}

// ── Markdown-lite renderer ───────────────────────────────────────────────────
function renderMarkdown(text) {
  if (!text) return null;

  const lines = text.split('\n');
  const elements = [];
  let listItems = [];
  let orderedItems = [];
  let key = 0;

  const flushList = () => {
    if (listItems.length) {
      elements.push(
        <ul key={key++} className="my-2 space-y-1.5 pl-1">
          {listItems.map((item, i) => (
            <li key={i} className="flex items-start gap-2.5 text-[15px] leading-relaxed text-ink-800">
              <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rotate-45 rounded-[2px] bg-saffron-500" />
              <span dangerouslySetInnerHTML={{ __html: inlineFormat(item) }} />
            </li>
          ))}
        </ul>
      );
      listItems = [];
    }
    if (orderedItems.length) {
      elements.push(
        <ol key={key++} className="my-2 list-none space-y-1.5 pl-1">
          {orderedItems.map((item, i) => (
            <li key={i} className="flex items-start gap-2.5 text-[15px] leading-relaxed text-ink-800">
              <span className="mt-0.5 flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md bg-saffron-500/10 font-mono text-[11px] font-bold text-saffron-600">{i + 1}</span>
              <span dangerouslySetInnerHTML={{ __html: inlineFormat(item) }} />
            </li>
          ))}
        </ol>
      );
      orderedItems = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    // Bullet list
    if (/^[•\-\*]\s+/.test(trimmed)) {
      flushList(); // flush ordered if switching
      listItems.push(trimmed.replace(/^[•\-\*]\s+/, ''));
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      flushList(); // flush unordered if switching
      orderedItems.push(trimmed.replace(/^\d+\.\s+/, ''));
      continue;
    }

    // Non-list line — flush any pending list first
    flushList();

    if (!trimmed) {
      elements.push(<div key={key++} className="h-1.5" />);
      continue;
    }

    // Headings ##
    if (trimmed.startsWith('## ')) {
      elements.push(
        <div key={key++} className="mb-1 mt-3 font-display text-[18px] font-medium text-ink-900">
          {trimmed.slice(3)}
        </div>
      );
      continue;
    }
    if (trimmed.startsWith('# ')) {
      elements.push(
        <div key={key++} className="mb-1 mt-3 font-display text-[21px] font-medium text-ink-900">
          {trimmed.slice(2)}
        </div>
      );
      continue;
    }

    // Normal paragraph
    elements.push(
      <p key={key++} className="text-[15.5px] leading-7 text-ink-800"
        dangerouslySetInnerHTML={{ __html: inlineFormat(trimmed) }} />
    );
  }

  // Flush any trailing list
  flushList();

  return <div className="space-y-0.5">{elements}</div>;
}

function inlineFormat(text) {
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold text-ink-900">$1</strong>')
    .replace(/__(.+?)__/g, '<strong class="font-semibold text-ink-900">$1</strong>')
    .replace(/_(.+?)_/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code class="bg-ink-900/[0.06] text-rani-600 px-1.5 py-0.5 rounded-md text-[12px] font-mono">$1</code>')
    .replace(/(₹[\d,]+(?:\s*(?:–|-)\s*₹[\d,]+)?)/g, '<span class="font-semibold text-peacock-700 bg-peacock-500/10 rounded px-1">$1</span>')
    .replace(/(\d+(?:\.\d+)?)\s*(km|hrs?|min|days?|nights?|persons?|people)/gi, '<span class="font-semibold text-saffron-700">$1 $2</span>');
}

// ── Nura avatar ──────────────────────────────────────────────────────────────
const NuraAvatar = ({ thinking = false }) => (
  <div className="relative mt-0.5 h-8 w-8 shrink-0">
    {thinking && <span className="absolute -inset-1 animate-ping-soft rounded-full bg-saffron-400/40" />}
    <div className="relative h-8 w-8 rounded-full bg-[radial-gradient(circle_at_30%_30%,#FFDB80,#FF8A3D_45%,#C02F65)] shadow-[0_4px_14px_-2px_rgba(239,108,30,0.55),inset_-3px_-4px_8px_rgba(0,0,0,0.2)]">
      <div className="absolute left-[22%] top-[16%] h-[30%] w-[40%] rounded-full bg-white/50 blur-[2px]" />
    </div>
  </div>
);

// ── Source chip ──────────────────────────────────────────────────────────────
const SourceChip = ({ source }) => (
  <a
    href={source.url}
    target="_blank"
    rel="noopener noreferrer"
    className="flex items-center gap-1.5 rounded-full border border-ink-900/[0.08] bg-white px-2.5 py-1.5 text-[11px] font-medium text-ink-500 shadow-card transition-all hover:-translate-y-px hover:border-saffron-500/30 hover:text-saffron-600"
  >
    <Globe size={10} className="shrink-0 opacity-60" />
    <span className="max-w-[120px] truncate">{source.title || new URL(source.url).hostname}</span>
    <ExternalLink size={9} className="shrink-0 opacity-40" />
  </a>
);

// ── Tool step indicator ──────────────────────────────────────────────────────
const ToolStep = ({ step, isLast }) => (
  <div className="relative flex items-start gap-3 pb-3 last:pb-0">
    {!isLast && <span className="absolute left-[7px] top-4 h-[calc(100%-8px)] w-px bg-ink-900/10" />}
    <span className={`relative mt-[3px] flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full border-2 ${
      step.status === 'done' ? 'border-peacock-500 bg-peacock-500' :
      step.status === 'error' ? 'border-red-400 bg-red-400' :
      'border-saffron-500 bg-white'
    }`}>
      {step.status === 'done' && <Check size={9} strokeWidth={4} className="text-white" />}
      {step.status !== 'done' && step.status !== 'error' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-saffron-500" />}
    </span>
    <span className={`text-[13px] leading-snug ${step.status === 'running' ? 'font-medium text-ink-800' : 'text-ink-500'}`}>{step.message}</span>
  </div>
);

// ── Thinking bubble ──────────────────────────────────────────────────────────
const ThinkingBubble = ({ text }) => (
  <div className="flex items-start gap-3">
    <NuraAvatar thinking />
    <div className="relative min-w-[260px] max-w-[360px] overflow-hidden rounded-2xl rounded-tl-md border border-ink-900/[0.06] bg-white/90 px-4 py-3.5 shadow-card backdrop-blur">
      <div className="text-shimmer text-[14px] font-semibold">Nura is planning your journey…</div>
      {/* plane gliding along a dotted route */}
      <div className="relative mt-3 h-3">
        <div className="absolute inset-x-0 top-1/2 border-t-2 border-dotted border-ink-900/15" />
        <motion.div
          className="absolute top-1/2 -translate-y-1/2 text-saffron-500"
          animate={{ left: ['0%', '92%'] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <svg width="16" height="12" viewBox="0 0 16 12"><path d="M0 4.5 L6 5 L10 0 L11.5 0 L9 5 L14 5.3 C15.5 5.4 15.5 6.6 14 6.7 L9 7 L11.5 12 L10 12 L6 7 L0 7.5 L1 6 Z" fill="currentColor" /></svg>
        </motion.div>
      </div>
      {text && (
        <p className="mt-2.5 text-[13px] leading-relaxed text-ink-500">{text}</p>
      )}
    </div>
  </div>
);

// ── Small action button ─────────────────────────────────────────────────────
const ActionBtn = ({ onClick, title, children }) => (
  <motion.button
    onClick={onClick}
    whileTap={{ scale: 0.85 }}
    className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ink-900/5 hover:text-ink-900"
    title={title}
  >
    {children}
  </motion.button>
);

const CopyBtn = ({ text }) => {
  const [done, setDone] = useState(false);
  return (
    <ActionBtn
      title="Copy"
      onClick={() => { navigator.clipboard.writeText(text || ''); setDone(true); setTimeout(() => setDone(false), 1400); }}
    >
      {done ? <Check size={14} className="text-peacock-600" /> : <Copy size={14} />}
    </ActionBtn>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// Main ChatMessage Component
// ═══════════════════════════════════════════════════════════════════════════════
export const ChatMessage = ({ msg, animate = true, onEdit }) => {
  // Thinking
  if (msg.role === 'thinking') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        className="self-start"
      >
        <ThinkingBubble text={msg.content} />
      </motion.div>
    );
  }

  // Tool steps (Agentic Reasoning Flow)
  if (msg.role === 'tool_steps') {
    const isCompleted = msg.steps.every(s => s.status === 'done' || s.status === 'error');
    const hasRunning = msg.steps.some(s => s.status === 'running');
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="my-1 ml-11 w-full max-w-[420px] self-start"
      >
        <details className="group overflow-hidden rounded-2xl border border-ink-900/[0.06] bg-white/80 shadow-card backdrop-blur" open={hasRunning || undefined}>
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 transition-colors hover:bg-sand-100/60">
            <div className="flex items-center gap-3">
              {hasRunning ? (
                <span className="relative flex h-5 w-5 items-center justify-center">
                  <span className="absolute inset-0 animate-spin rounded-full border-2 border-saffron-500/20 border-t-saffron-500" />
                  <span className="h-1.5 w-1.5 rounded-full bg-saffron-500" />
                </span>
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-peacock-500 shadow-[0_0_0_4px_rgba(20,184,166,0.15)]">
                  <Check size={11} strokeWidth={3.5} className="text-white" />
                </span>
              )}
              <span className={`text-[13px] font-semibold ${hasRunning ? 'text-shimmer' : 'text-ink-800'}`}>
                {hasRunning ? 'Nura is working…' : isCompleted ? 'Research complete' : 'Task completed'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-ink-900/[0.05] px-2 py-0.5 text-[11px] font-semibold text-ink-500">{msg.steps.length} steps</span>
              <svg className="h-4 w-4 text-ink-400 transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
            </div>
          </summary>
          <div className="border-t border-ink-900/[0.05] bg-sand-50/60 px-4 py-3.5">
            {(msg.steps || []).map((step, i) => (
              <ToolStep key={i} step={step} isLast={i === msg.steps.length - 1} />
            ))}
          </div>
        </details>
      </motion.div>
    );
  }

  // User message
  if (msg.role === 'user') {
    const handleEditUser = () => { if (onEdit) onEdit(msg.content || ''); };
    return (
      <motion.div
        initial={{ opacity: 0, x: 24, scale: 0.96 }}
        animate={{ opacity: 1, x: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className="group mb-1 flex flex-col items-end gap-1 self-end"
      >
        <div className={`max-w-[75%] rounded-[22px] rounded-br-md px-5 py-3.5 text-[15.5px] leading-7 ${
          msg.isInterim
            ? 'border-2 border-dashed border-peacock-400/60 bg-peacock-500/5 italic text-ink-500'
            : 'bg-gradient-to-br from-ink-800 to-ink-950 text-white shadow-[0_10px_30px_-12px_rgba(10,16,41,0.6)]'
        }`}>
          {msg.isInterim && <span className="mr-2 inline-flex translate-y-[1px] items-center gap-[2px]">{[0, 1, 2].map(i => <span key={i} className="inline-block h-3 w-[3px] origin-center animate-eq rounded-full bg-peacock-500" style={{ animationDelay: `${i * 0.15}s` }} />)}</span>}
          {msg.content}
        </div>
        <div className="mt-[-2px] flex items-center gap-1 pr-1 transition-opacity duration-200 sm:opacity-0 sm:group-hover:opacity-100">
          <CopyBtn text={msg.content} />
          <ActionBtn onClick={handleEditUser} title="Edit">
            <Edit size={14} />
          </ActionBtn>
        </div>
      </motion.div>
    );
  }

  // Agent / knowledge message
  if (msg.role === 'agent' || msg.role === 'knowledge') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const displayed = useTypewriter(msg.content || '', 12, animate && !msg._typed);
    const hasWebSources = msg.webSources?.length > 0;
    const isTyping = displayed.length < (msg.content || '').length;

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        className="group flex w-full max-w-[100%] items-start gap-3 self-start"
      >
        <NuraAvatar thinking={isTyping} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-ink-900">
            Nura
            {msg.role === 'knowledge' && (
              <span className="flex items-center gap-1 rounded-full bg-peacock-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-peacock-700">
                <BookOpen size={10} /> Local knowledge
              </span>
            )}
          </div>
          <div className={`${msg.isError ? 'flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3' : 'rounded-2xl rounded-tl-md border border-ink-900/[0.05] bg-white/85 px-5 py-4 shadow-card backdrop-blur'}`}>
            {msg.isError && <AlertTriangle size={16} className="mt-1 shrink-0 text-red-500" />}
            <div className="min-w-0">
              {renderMarkdown(displayed || msg.content)}
              {isTyping && <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-[3px] animate-pulse bg-saffron-500" />}
            </div>
          </div>

          {/* Web source chips */}
          {hasWebSources && (
            <AnimatePresence>
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-wrap gap-1.5"
              >
                <span className="mr-1 self-center text-[10px] font-bold uppercase tracking-widest text-ink-400">Sources</span>
                {msg.webSources.slice(0, 4).map((src, i) => (
                  <SourceChip key={i} source={src} />
                ))}
              </motion.div>
            </AnimatePresence>
          )}

          {/* Action buttons (Copy, Thumbs up/down) */}
          {!msg.isInterim && !msg.isError && displayed.length === (msg.content || '').length && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-[-2px] flex items-center gap-0.5">
              <CopyBtn text={msg.content} />
              <ActionBtn title="Good response">
                <ThumbsUp size={14} />
              </ActionBtn>
              <ActionBtn title="Bad response">
                <ThumbsDown size={14} />
              </ActionBtn>
            </motion.div>
          )}
        </div>
      </motion.div>
    );
  }

  return null;
};
