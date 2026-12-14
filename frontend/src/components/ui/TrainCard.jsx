import React from 'react';
import { motion } from 'framer-motion';
import { TrainFront } from 'lucide-react';

export default function TrainCard({ candidate, onSelect }) {

  const depTime = new Date(candidate.departure).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  const arrTime = candidate.arrival ? new Date(candidate.arrival).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '--:--';
  const hours = Math.floor(candidate.duration_minutes / 60);
  const mins = candidate.duration_minutes % 60;

  const classes = candidate.class_options || [];

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      className="group relative flex flex-col overflow-hidden rounded-[20px] border border-ink-900/[0.06] bg-white shadow-card transition-shadow hover:shadow-lift sm:flex-row"
    >
      <div className="flex-1 p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-peacock-500/10 text-peacock-700">
            <TrainFront size={15} />
          </span>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-bold text-ink-900">{candidate.train_name}</div>
            <div className="font-mono text-[11px] text-ink-400">#{candidate.train_number}</div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[24px] font-bold leading-none text-ink-900">{depTime}</div>
            <div className="mt-1 font-mono text-[12px] font-semibold tracking-wider text-ink-500">{candidate.from_code}</div>
          </div>

          <div className="flex flex-1 flex-col items-center px-2">
            <div className="mb-1 text-[11px] font-medium text-ink-400">{hours}h {mins}m</div>
            <div className="relative h-[6px] w-full">
              {/* rail track */}
              <div className="absolute inset-x-0 top-0 border-t border-ink-300" />
              <div className="absolute inset-x-0 bottom-0 border-t border-ink-300" />
              <div className="absolute inset-0" style={{ backgroundImage: 'repeating-linear-gradient(90deg, rgba(10,16,41,0.2) 0 2px, transparent 2px 8px)' }} />
            </div>
            <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-peacock-700">Direct</div>
          </div>

          <div className="text-right">
            <div className="text-[24px] font-bold leading-none text-ink-900">{arrTime}</div>
            <div className="mt-1 font-mono text-[12px] font-semibold tracking-wider text-ink-500">{candidate.to_code}</div>
          </div>
        </div>

        {/* Classes Available */}
        {classes.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {classes.map((cls) => (
              <div key={cls.class_code} className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${cls.availability === 'available' ? 'border-peacock-500/20 bg-peacock-500/5' : 'border-marigold-500/25 bg-marigold-400/10'}`}>
                <span className="font-bold text-ink-900">{cls.class_code}</span>
                <span className="text-ink-500">₹{cls.price_inr}</span>
                <span className={`font-bold ${cls.availability === 'available' ? 'text-peacock-700' : 'text-saffron-700'}`}>
                  {cls.availability === 'available' ? 'AVL' : 'WL'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Perforation */}
      <div className="relative hidden w-0 sm:block">
        <span className="absolute -top-2.5 left-1/2 h-5 w-5 -translate-x-1/2 rounded-full bg-sand-100" />
        <span className="absolute -bottom-2.5 left-1/2 h-5 w-5 -translate-x-1/2 rounded-full bg-sand-100" />
        <span className="absolute inset-y-3 left-0 border-l-2 border-dotted border-ink-900/10" />
      </div>
      <div className="mx-4 border-t-2 border-dotted border-ink-900/10 sm:hidden" />

      <div className="flex items-center justify-between gap-3 bg-sand-50/80 p-4 sm:w-[150px] sm:flex-col sm:justify-center sm:p-5">
        <div className="sm:text-center">
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-400">Starts from</div>
          <div className="text-[20px] font-bold text-ink-900">₹{candidate.price_inr.toLocaleString()}</div>
        </div>
        <motion.button
          whileTap={{ scale: 0.94 }}
          onClick={() => onSelect(candidate)}
          className="rounded-full bg-gradient-to-r from-peacock-500 to-peacock-700 px-5 py-2 text-[13px] font-semibold text-white shadow-glow-teal transition-transform hover:-translate-y-px sm:mt-2 sm:w-full"
        >
          Select
        </motion.button>
      </div>
    </motion.div>
  );
}
