import React from 'react';
import { motion } from 'framer-motion';
import { Plane } from 'lucide-react';

export default function FlightCard({ candidate, onSelect }) {
  // candidate is the TravelCandidate object from the backend

  const depTime = new Date(candidate.departure).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  const arrTime = candidate.arrival ? new Date(candidate.arrival).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '--:--';
  const hours = Math.floor(candidate.duration_minutes / 60);
  const mins = candidate.duration_minutes % 60;

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      className="group relative flex flex-col overflow-hidden rounded-[20px] border border-ink-900/[0.06] bg-white shadow-card transition-shadow hover:shadow-lift sm:flex-row"
    >
      {/* Main ticket body */}
      <div className="flex-1 p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-saffron-500/10 text-saffron-600">
            <Plane size={15} />
          </span>
          <div>
            <div className="text-[13px] font-bold text-ink-900">{candidate.carrier || "Airline"}</div>
            <div className="font-mono text-[11px] text-ink-400">{candidate.flight_number}</div>
          </div>
          <span className={`ml-auto rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${candidate.stops === 0 ? 'bg-peacock-500/10 text-peacock-700' : 'bg-marigold-400/15 text-saffron-700'}`}>
            {candidate.stops === 0 ? "Non-stop" : `${candidate.stops} stop`}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[24px] font-bold leading-none text-ink-900">{depTime}</div>
            <div className="mt-1 font-mono text-[12px] font-semibold tracking-wider text-ink-500">{candidate.from_code}</div>
          </div>

          <div className="flex flex-1 flex-col items-center px-2">
            <div className="mb-1 text-[11px] font-medium text-ink-400">{hours}h {mins}m</div>
            <div className="relative flex w-full items-center">
              <span className="h-1.5 w-1.5 rounded-full border border-ink-300" />
              <span className="flex-1 border-t border-dashed border-ink-300" />
              <Plane size={13} className="mx-1 text-saffron-500 transition-transform duration-500 group-hover:translate-x-1" />
              <span className="flex-1 border-t border-dashed border-ink-300" />
              <span className="h-1.5 w-1.5 rounded-full bg-ink-300" />
            </div>
          </div>

          <div className="text-right">
            <div className="text-[24px] font-bold leading-none text-ink-900">{arrTime}</div>
            <div className="mt-1 font-mono text-[12px] font-semibold tracking-wider text-ink-500">{candidate.to_code}</div>
          </div>
        </div>
      </div>

      {/* Perforation */}
      <div className="relative hidden w-0 sm:block">
        <span className="absolute -top-2.5 left-1/2 h-5 w-5 -translate-x-1/2 rounded-full bg-sand-100" />
        <span className="absolute -bottom-2.5 left-1/2 h-5 w-5 -translate-x-1/2 rounded-full bg-sand-100" />
        <span className="absolute inset-y-3 left-0 border-l-2 border-dotted border-ink-900/10" />
      </div>
      <div className="mx-4 border-t-2 border-dotted border-ink-900/10 sm:hidden" />

      {/* Stub */}
      <div className="flex items-center justify-between gap-3 bg-sand-50/80 p-4 sm:w-[150px] sm:flex-col sm:justify-center sm:p-5">
        <div className="sm:text-center">
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-400">Fare</div>
          <div className="text-[20px] font-bold text-ink-900">₹{candidate.price_inr.toLocaleString()}</div>
        </div>
        <motion.button
          whileTap={{ scale: 0.94 }}
          onClick={() => onSelect(candidate)}
          className="btn-sunrise px-5 py-2 text-[13px] sm:mt-2 sm:w-full"
        >
          Select
        </motion.button>
      </div>
    </motion.div>
  );
}
