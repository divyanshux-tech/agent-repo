import React from 'react';
import { Download, CalendarDays, Users, Wallet, MapPin, Train, BedDouble, Lightbulb, Clock, ArrowLeft } from 'lucide-react';

/**
 * Itinerary — the plan lives on its own page (/itinerary), not over the 360° view.
 *
 * When plan_itinerary returns, the page keeps the plan (savePlan) and shows a small
 * card with "Review itinerary" (opens /itinerary in a new tab so the live voice
 * call keeps running) and "Download PDF". The PDF is the browser's own Save-as-PDF
 * of a print-styled copy, so Hindi and every other script come out right.
 */

const STORE_KEY = 'nura.itinerary';
const GROUP_WORDS = { solo: 'Solo', couple: 'Couple', friends: 'Friends', family: 'Family' };
const CATEGORY_WORDS = {
  stay: 'Stay', food: 'Food', local_transport: 'Local transport', intercity_travel: 'Getting there',
  activities: 'Activities & entry', buffer: 'Buffer',
};
const inr = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : `₹${Math.round(Number(n)).toLocaleString('en-IN')}`);
const niceDate = (iso, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', opts);
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ── keeping the plan between pages / tabs ─────────────────────────────── */
export function savePlan(plan) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(plan)); } catch { /* storage full or blocked */ }
}
export function loadPlan() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)); } catch { return null; }
}
/** Open the full plan in a new tab, so a live voice call on this tab keeps going. */
export function openPlanPage(plan) {
  if (plan) savePlan(plan);
  window.open('/itinerary', '_blank', 'noopener');
}

export function tripOf(plan) {
  const t = plan?.trip || {};
  return {
    destination: t.destination || plan?.destination || 'Your trip',
    origin: t.origin || plan?.origin,
    days: t.days || plan?.total_days || plan?.days?.length || 0,
    start: t.start_date, end: t.end_date,
    travellers: t.travellers || 1,
    group: GROUP_WORDS[t.group_type] || (t.travellers > 1 ? 'Group' : 'Solo'),
    pace: t.pace,
    budget: t.budget_inr ?? plan?.total_budget_inr,
    perPerson: t.per_person_inr,
    spend: plan?.estimated_total_spend_inr,
  };
}

function printHtml(plan) {
  const t = tripOf(plan);
  const split = (plan.budget?.categories || []).map((c) =>
    `<tr><td>${esc(CATEGORY_WORDS[c.category] || c.category)}</td><td>${inr(c.total_inr)}</td><td>${inr(c.per_person_inr)}</td></tr>`).join('');
  const days = (plan.days || []).map((d) => `
    <section class="day">
      <h2>Day ${esc(d.day)}${d.date ? ` · ${esc(niceDate(d.date))}` : ''} — ${esc(d.title || '')}</h2>
      ${d.estimated_spend_inr ? `<p class="muted">About ${inr(d.estimated_spend_inr)} this day</p>` : ''}
      <table class="slots">${(d.slots || []).map((s) => `
        <tr><td class="time">${esc(s.time || '')}</td><td>
          <b>${esc(s.activity || '')}</b>${s.estimated_cost_inr ? ` <span class="muted">· ${inr(s.estimated_cost_inr)}</span>` : ''}
          ${s.description ? `<div>${esc(s.description)}</div>` : ''}
          ${s.tips ? `<div class="tip">Tip: ${esc(s.tips)}</div>` : ''}
        </td></tr>`).join('')}
      </table>
    </section>`).join('');
  const tips = (plan.tips || []).map((x) => `<li>${esc(x)}</li>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(t.destination)} — ${esc(t.days)}-day plan</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  body { font-family: "Inter", "Noto Sans", "Noto Sans Devanagari", system-ui, sans-serif; color: #17202a; font-size: 11pt; line-height: 1.45; }
  h1 { font-size: 22pt; margin: 0 0 2mm; } h2 { font-size: 13pt; margin: 0 0 1mm; color: #0f5e63; }
  .muted { color: #6b7680; font-size: 9.5pt; margin: 0 0 2mm; }
  .facts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; margin: 5mm 0; }
  .facts div { border: 1px solid #dde3e6; border-radius: 3mm; padding: 2.5mm 3mm; }
  .facts small { display: block; color: #6b7680; font-size: 8.5pt; text-transform: uppercase; letter-spacing: .06em; }
  table { width: 100%; border-collapse: collapse; } td { vertical-align: top; padding: 1.6mm 2mm; border-bottom: 1px solid #eef1f3; }
  .split td:not(:first-child) { text-align: right; white-space: nowrap; }
  .time { width: 16mm; font-weight: 600; color: #0f5e63; white-space: nowrap; }
  .tip { color: #8a5a1f; font-size: 9.5pt; }
  .day { break-inside: avoid-page; margin-top: 6mm; }
  .box { border: 1px solid #dde3e6; border-radius: 3mm; padding: 3mm 4mm; margin-top: 4mm; }
  .foot { margin-top: 8mm; color: #6b7680; font-size: 8.5pt; }
</style></head><body>
  <h1>${esc(t.destination)} · ${esc(t.days)} days</h1>
  <p class="muted">${t.start ? `${esc(niceDate(t.start, { day: 'numeric', month: 'long', year: 'numeric' }))} – ${esc(niceDate(t.end, { day: 'numeric', month: 'long', year: 'numeric' }))} · ` : ''}${esc(t.group)}, ${esc(t.travellers)} ${t.travellers > 1 ? 'people' : 'person'}${t.origin ? ` · from ${esc(t.origin)}` : ''}</p>
  <div class="facts">
    <div><small>Budget</small>${inr(t.budget)}</div>
    <div><small>Per person</small>${inr(t.perPerson)}</div>
    <div><small>Estimated spend</small>${inr(t.spend)}</div>
    <div><small>Pace</small>${esc(t.pace || 'moderate')}</div>
  </div>
  ${plan.how_to_reach ? `<div class="box"><b>How to reach</b><div>${esc(plan.how_to_reach)}</div></div>` : ''}
  ${plan.stay_recommendation ? `<div class="box"><b>Where to stay</b><div>${esc(plan.stay_recommendation)}</div></div>` : ''}
  ${split ? `<div class="box"><b>Budget split</b><table class="split"><tr><td></td><td class="muted">Total</td><td class="muted">Per person</td></tr>${split}</table></div>` : ''}
  ${days}
  ${tips ? `<div class="box"><b>Good to know</b><ul>${tips}</ul></div>` : ''}
  <p class="foot">Planned with Safar · Plan Through Us. Prices are estimates — check timings and fares before you go.${plan.is_template ? ' This is a basic template plan.' : ''}</p>
</body></html>`;
}

/** Print the plan to PDF through a hidden frame. Returns what happened, for the voice guide. */
export function downloadItineraryPdf(plan) {
  if (!plan?.days?.length) return { unavailable: 'There is no itinerary to save yet.' };
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const doc = frame.contentWindow.document;
  doc.open();
  doc.write(printHtml(plan));
  doc.close();
  setTimeout(() => {
    try { frame.contentWindow.focus(); frame.contentWindow.print(); } finally {
      setTimeout(() => frame.remove(), 2000);
    }
  }, 350);
  return { done: true, note: 'The save-as-PDF dialog is open on screen; choose "Save as PDF" to download.' };
}

const Box = ({ icon: Icon, title, children }) => (
  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-white/45"><Icon className="h-3.5 w-3.5" />{title}</div>
    {children}
  </div>
);

/** The whole plan, in the app's dark theme. Used by pages/ItineraryPage. */
export default function ItineraryView({ plan, onBack }) {
  const t = tripOf(plan);
  const facts = [
    { icon: CalendarDays, label: 'Dates', value: t.start ? `${niceDate(t.start)} – ${niceDate(t.end)}` : `${t.days} days` },
    { icon: Clock, label: 'Days', value: `${t.days} day${t.days === 1 ? '' : 's'}${t.pace ? ` · ${t.pace}` : ''}` },
    { icon: Users, label: 'Travelling', value: `${t.group} · ${t.travellers} ${t.travellers > 1 ? 'people' : 'person'}` },
    { icon: Wallet, label: 'Budget', value: `${inr(t.budget)}${t.perPerson && t.travellers > 1 ? ` (${inr(t.perPerson)} each)` : ''}` },
  ];

  return (
    <div className="min-h-[100dvh] bg-forest-950 text-white">
      <header className="sticky top-0 z-10 border-b border-white/[0.06] bg-forest-950/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-5 py-3.5 sm:px-8">
          {onBack && (
            <button onClick={onBack} className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-white/60 hover:text-white" aria-label="Back">
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[10.5px] uppercase tracking-[0.2em] text-brass-300/90">Your itinerary</div>
            <h1 className="truncate text-[19px] font-medium">{t.destination}{t.origin ? <span className="font-normal text-white/45"> · from {t.origin}</span> : null}</h1>
          </div>
          <button onClick={() => downloadItineraryPdf(plan)} className="flex items-center gap-2 rounded-full bg-brass-400 px-4 py-2 text-[13px] font-medium text-forest-950 hover:bg-brass-300">
            <Download className="h-4 w-4" /> Download PDF
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-6 sm:px-8">
        {plan.is_template && (
          <div className="mb-4 rounded-xl border border-brass-400/25 bg-brass-400/10 px-4 py-2.5 text-[13px] text-brass-200">
            The planner couldn't be reached, so this is a basic template. Treat timings as a starting point.
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {facts.map(({ icon: Icon, label, value }) => (
            <div key={label} className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3">
              <div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.16em] text-white/40"><Icon className="h-3.5 w-3.5" />{label}</div>
              <div className="mt-1 text-[14px] text-white/90">{value}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
          <ol className="space-y-4">
            {(plan.days || []).map((d) => (
              <li key={d.day} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 sm:p-5">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="rounded-full bg-brass-400/15 px-2.5 py-0.5 text-[12px] font-medium text-brass-200">Day {d.day}</span>
                  {d.date && <span className="text-[12.5px] text-white/45">{niceDate(d.date)}</span>}
                  <h2 className="min-w-0 flex-1 text-[15.5px] font-medium text-white">{d.title}</h2>
                  {d.estimated_spend_inr ? <span className="text-[12.5px] text-white/45">≈ {inr(d.estimated_spend_inr)}</span> : null}
                </div>
                <ul className="mt-3 space-y-3 border-l border-white/10 pl-4">
                  {(d.slots || []).map((s, i) => (
                    <li key={i} className="relative">
                      <span className="absolute -left-[20.5px] top-1.5 h-2 w-2 rounded-full bg-brass-400" />
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="w-12 text-[12.5px] font-medium tabular-nums text-brass-300">{s.time}</span>
                        <span className="text-[14px] text-white/90">{s.activity}</span>
                        {s.estimated_cost_inr ? <span className="text-[12px] text-white/40">{inr(s.estimated_cost_inr)}</span> : null}
                      </div>
                      {s.description && <p className="mt-0.5 pl-14 text-[13px] leading-relaxed text-white/60">{s.description}</p>}
                      {s.tips && <p className="mt-0.5 pl-14 text-[12.5px] text-brass-200/80">Tip: {s.tips}</p>}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>

          <aside className="space-y-4">
            {plan.budget?.categories?.length > 0 && (
              <Box icon={Wallet} title="Budget split">
                {plan.budget.categories.map((c) => (
                  <div key={c.category} className="py-1.5">
                    <div className="flex justify-between text-[13px] text-white/80"><span>{CATEGORY_WORDS[c.category] || c.category}</span><span className="tabular-nums">{inr(c.total_inr)}</span></div>
                    <div className="mt-1 h-1 rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-brass-400/80" style={{ width: `${Math.round(c.share * 100)}%` }} /></div>
                  </div>
                ))}
                {t.spend ? <div className="mt-2 border-t border-white/[0.06] pt-2 text-[12.5px] text-white/50">Estimated spend {inr(t.spend)}</div> : null}
              </Box>
            )}
            {plan.how_to_reach && <Box icon={Train} title="How to reach"><p className="text-[13px] leading-relaxed text-white/70">{plan.how_to_reach}</p></Box>}
            {plan.stay_recommendation && <Box icon={BedDouble} title="Where to stay"><p className="text-[13px] leading-relaxed text-white/70">{plan.stay_recommendation}</p></Box>}
            {plan.best_season && <Box icon={MapPin} title="Best season"><p className="text-[13px] text-white/70">{plan.best_season}</p></Box>}
            {plan.tips?.length > 0 && (
              <Box icon={Lightbulb} title="Good to know">
                <ul className="list-disc space-y-1 pl-4 text-[13px] text-white/70">{plan.tips.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </Box>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
