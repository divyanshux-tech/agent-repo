import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sun, Sunset, Moon, UtensilsCrossed, MapPin, Train, Plane,
  Hotel, ChevronDown, Download, Clock, Wallet, Lightbulb, CalendarDays,
} from 'lucide-react';

// ─── Slot type → icon + colour ──────────────────────────────────────────────
const SLOT_CONFIG = {
  travel:   { icon: Plane,            color: '#EF6C1E', bg: 'bg-saffron-500/10',  label: 'Travel'   },
  train:    { icon: Train,            color: '#0D9488', bg: 'bg-peacock-500/10',  label: 'Train'    },
  checkin:  { icon: Hotel,            color: '#C02F65', bg: 'bg-rani-500/10',     label: 'Check-in' },
  checkout: { icon: Hotel,            color: '#C79A1E', bg: 'bg-marigold-500/15', label: 'Check-out'},
  explore:  { icon: MapPin,           color: '#EF6C1E', bg: 'bg-saffron-500/10',  label: 'Explore'  },
  activity: { icon: MapPin,           color: '#C02F65', bg: 'bg-rani-500/10',     label: 'Activity' },
  food:     { icon: UtensilsCrossed,  color: '#0F766E', bg: 'bg-peacock-500/10',  label: 'Food'     },
};

function getTimeOfDay(time) {
  if (!time) return 'morning';
  const hour = parseInt(time.split(':')[0], 10);
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  if (hour < 21) return 'evening';
  return 'night';
}

// ─── Single time slot row ────────────────────────────────────────────────────
const SlotRow = ({ slot }) => {
  const config = SLOT_CONFIG[slot.type] || SLOT_CONFIG.explore;
  const Icon = config.icon;

  return (
    <div className="group flex items-start gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-sand-100/70">
      {/* Time */}
      <div className="w-12 shrink-0 pt-1 text-right">
        <span className="font-mono text-[11px] font-medium text-ink-400">{slot.time || ''}</span>
      </div>

      {/* Icon */}
      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${config.bg} transition-transform group-hover:scale-110`}>
        <Icon size={14} color={config.color} />
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-semibold leading-tight text-ink-900">
          {slot.activity}
        </div>
        {slot.description && (
          <div className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-ink-500">
            {slot.description}
          </div>
        )}
      </div>

      {/* Cost */}
      {slot.estimated_cost_inr > 0 && (
        <div className="shrink-0 pt-0.5 text-right">
          <span className="rounded-md bg-peacock-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-peacock-700">
            ₹{slot.estimated_cost_inr.toLocaleString('en-IN')}
          </span>
        </div>
      )}
    </div>
  );
};

const PeriodLabel = ({ icon: Icon, label, className }) => (
  <div className={`mb-1 ml-2 flex items-center gap-1.5 ${className}`}>
    <Icon size={12} />
    <span className="text-[10px] font-bold uppercase tracking-[0.18em]">{label}</span>
  </div>
);

// ─── Single day card ─────────────────────────────────────────────────────────
const DayCard = ({ day, index, totalBudget, isLast }) => {
  const [expanded, setExpanded] = useState(index === 0);

  const spend = day.estimated_spend_inr || 0;
  const spendPct = totalBudget > 0 ? Math.min(100, (spend / totalBudget) * 100 * (day.totalDays || 1)) : 0;

  const morningSlots   = day.slots?.filter(s => getTimeOfDay(s.time) === 'morning') || [];
  const afternoonSlots = day.slots?.filter(s => getTimeOfDay(s.time) === 'afternoon') || [];
  const eveningSlots   = day.slots?.filter(s => ['evening', 'night'].includes(getTimeOfDay(s.time))) || [];

  return (
    <motion.div
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.08, type: 'spring', stiffness: 260, damping: 26 }}
      className="relative pl-12"
    >
      {/* Timeline spine + node */}
      {!isLast && <span className="absolute bottom-[-12px] left-[19px] top-10 w-[2px] bg-gradient-to-b from-saffron-500/40 to-ink-900/5" />}
      <div className={`absolute left-0 top-2 flex h-10 w-10 items-center justify-center rounded-2xl text-[13px] font-bold shadow-card transition-all ${
        expanded ? 'bg-saffron-gradient text-white shadow-glow' : 'border border-ink-900/10 bg-white text-ink-700'
      }`}>
        {day.day}
      </div>

      <div className={`overflow-hidden rounded-2xl border bg-white transition-shadow ${expanded ? 'border-saffron-500/20 shadow-lift' : 'border-ink-900/[0.06] shadow-card hover:shadow-lift'}`}>
        {/* Day header */}
        <button
          onClick={() => setExpanded(e => !e)}
          className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-sand-50"
        >
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-400">Day {day.day}</div>
            <div className="font-display text-[16px] font-medium leading-tight text-ink-900">
              {day.title || `Day ${day.day}`}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="flex items-center justify-end gap-1 text-[12px] font-semibold text-peacock-700">
                <Wallet size={11} /> ₹{spend.toLocaleString('en-IN')}
              </div>
              <div className="text-[10.5px] text-ink-400">{day.slots?.length || 0} stops</div>
            </div>
            <motion.span animate={{ rotate: expanded ? 180 : 0 }} className="flex h-7 w-7 items-center justify-center rounded-full bg-ink-900/5 text-ink-500">
              <ChevronDown size={14} />
            </motion.span>
          </div>
        </button>

        {/* Spend bar */}
        <div className="mx-4 h-1 overflow-hidden rounded-full bg-ink-900/[0.05]">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-peacock-400 to-peacock-600"
            initial={{ width: 0 }}
            animate={{ width: `${spendPct}%` }}
            transition={{ duration: 0.8, delay: index * 0.08 + 0.2 }}
          />
        </div>

        {/* Expanded slots */}
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
              className="overflow-hidden"
            >
              <div className="space-y-2 px-2 pb-3 pt-3">
                {morningSlots.length > 0 && (
                  <div>
                    <PeriodLabel icon={Sun} label="Morning" className="text-marigold-500" />
                    {morningSlots.map((slot, i) => <SlotRow key={i} slot={slot} />)}
                  </div>
                )}
                {afternoonSlots.length > 0 && (
                  <div>
                    <PeriodLabel icon={Sunset} label="Afternoon" className="text-saffron-600" />
                    {afternoonSlots.map((slot, i) => <SlotRow key={i} slot={slot} />)}
                  </div>
                )}
                {eveningSlots.length > 0 && (
                  <div>
                    <PeriodLabel icon={Moon} label="Evening" className="text-ink-600" />
                    {eveningSlots.map((slot, i) => <SlotRow key={i} slot={slot} />)}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

// ─── Full itinerary view ─────────────────────────────────────────────────────
export const ItineraryView = ({ itinerary, onDownload }) => {
  if (!itinerary || !itinerary.days?.length) return null;

  const totalDays = itinerary.total_days || itinerary.days.length;
  const totalBudget = itinerary.total_budget_inr || 0;
  const totalSpend = itinerary.days.reduce((sum, d) => sum + (d.estimated_spend_inr || 0), 0);
  const destination = itinerary.destination || 'Trip';
  const overBudget = totalBudget > 0 && totalSpend > totalBudget;

  // Inject totalDays into each day for spend bar calculation
  const daysWithMeta = itinerary.days.map(d => ({ ...d, totalDays }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-[580px] self-start"
    >
      {/* Header — boarding-pass style hero */}
      <div className="relative mb-5 overflow-hidden rounded-[24px] bg-gradient-to-br from-ink-800 via-ink-900 to-ink-950 p-5 text-white shadow-lift">
        <div className="bg-jaali-light absolute inset-0 opacity-80" />
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-saffron-500/30 blur-3xl" />
        <div className="absolute -bottom-12 left-10 h-32 w-32 rounded-full bg-peacock-400/20 blur-3xl" />

        <div className="relative flex items-start justify-between gap-4">
          <div>
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-marigold-400">
              <CalendarDays size={11} /> Day-by-day itinerary
            </div>
            <div className="font-display text-[28px] font-light leading-tight">
              {destination} <span className="italic text-gradient-saffron">· {totalDays} days</span>
            </div>
          </div>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onDownload}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[12px] font-bold text-ink-900 shadow-card"
          >
            <Download size={13} />
            PDF
          </motion.button>
        </div>

        {/* Budget summary */}
        <div className="relative mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-white/[0.06] p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-white/50">Est. spend</div>
            <div className={`text-[15px] font-bold ${overBudget ? 'text-rani-400' : 'text-peacock-300'}`}>₹{totalSpend.toLocaleString('en-IN')}</div>
          </div>
          <div className="rounded-xl bg-white/[0.06] p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-white/50">Budget</div>
            <div className="text-[15px] font-bold">{totalBudget > 0 ? `₹${totalBudget.toLocaleString('en-IN')}` : '—'}</div>
          </div>
          <div className="rounded-xl bg-white/[0.06] p-2.5">
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-white/50"><Clock size={9} /> Duration</div>
            <div className="text-[15px] font-bold">{totalDays} days</div>
          </div>
        </div>

        {/* Overall budget bar */}
        {totalBudget > 0 && (
          <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <motion.div
              className={`h-full rounded-full ${overBudget ? 'bg-rani-500' : 'bg-gradient-to-r from-peacock-300 to-marigold-400'}`}
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(100, (totalSpend / totalBudget) * 100)}%` }}
              transition={{ duration: 1.2 }}
            />
          </div>
        )}
      </div>

      {/* Tips */}
      {itinerary.tips?.length > 0 && (
        <div className="mb-5 rounded-2xl border border-marigold-500/25 bg-marigold-400/10 px-4 py-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-saffron-700">
            <Lightbulb size={12} /> Travel tips
          </div>
          {itinerary.tips.slice(0, 3).map((tip, i) => (
            <div key={i} className="flex gap-2 text-[12.5px] leading-snug text-ink-700">
              <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-saffron-500" />{tip}
            </div>
          ))}
        </div>
      )}

      {/* Day cards */}
      <div className="space-y-3">
        {daysWithMeta.map((day, i) => (
          <DayCard
            key={day.day || i}
            day={day}
            index={i}
            totalBudget={totalBudget}
            isLast={i === daysWithMeta.length - 1}
          />
        ))}
      </div>

      {/* Footer */}
      <div className="mt-5 flex gap-2">
        <button
          onClick={onDownload}
          className="btn-sunrise flex-1 py-3.5 text-[13.5px]"
        >
          <Download size={15} />
          Download full itinerary PDF
        </button>
      </div>
    </motion.div>
  );
};
