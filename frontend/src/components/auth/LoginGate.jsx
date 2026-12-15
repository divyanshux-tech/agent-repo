import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, X, History, Mic, MessageSquare } from 'lucide-react';

/**
 * Shown when the free trial is used up (2 chat + 2 voice sessions as a guest).
 * Signing in keeps everything tried so far: the guest's conversations move into the account.
 */
export const LoginGate = ({ open, message, kind = 'chat', onClose }) => {
  const location = useLocation();
  const next = encodeURIComponent(location.pathname + location.search);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog" aria-modal="true" aria-labelledby="login-gate-title"
        >
          <motion.div
            className="relative w-full max-w-[420px] rounded-[28px] border border-white/90 bg-meadow-100 p-7 text-pine-900 shadow-2xl"
            initial={{ y: 16, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
          >
            {onClose && (
              <button onClick={onClose} aria-label="Close"
                className="absolute right-4 top-4 rounded-full p-1.5 text-pine-400 transition-colors hover:bg-pine-900/5 hover:text-pine-900">
                <X size={16} />
              </button>
            )}
            <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-full bg-pine-900 text-zest-400">
              <Lock size={18} strokeWidth={1.75} />
            </span>
            <h2 id="login-gate-title" className="font-heading text-[28px] font-light leading-[1.05] tracking-[-0.04em]">
              Your free {kind === 'voice' ? 'voice sessions are' : 'chats are'} used up.
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed text-pine-600">
              {message || 'Log in with your email to keep planning.'}
            </p>
            <ul className="mt-5 space-y-2.5 text-[13px] text-pine-700">
              <li className="flex items-center gap-2.5"><MessageSquare size={14} className="text-pine-500" /> Unlimited chat and voice sessions</li>
              <li className="flex items-center gap-2.5"><History size={14} className="text-pine-500" /> Full history, on any device</li>
              <li className="flex items-center gap-2.5"><Mic size={14} className="text-pine-500" /> The guide remembers your past trips</li>
            </ul>
            <div className="mt-7 flex flex-col gap-2.5">
              <Link to={`/auth?mode=signup&next=${next}`} className="btn-zest w-full justify-center py-3.5 text-[14px] font-medium">
                Sign up with email
              </Link>
              <Link to={`/auth?mode=login&next=${next}`}
                className="flex w-full items-center justify-center rounded-full border border-pine-900/15 bg-white/60 py-3.5 text-[14px] text-pine-800 transition-colors hover:bg-white">
                I already have an account
              </Link>
            </div>
            <p className="mt-4 text-center text-[11.5px] text-pine-400">What you tried as a guest moves into your account.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
