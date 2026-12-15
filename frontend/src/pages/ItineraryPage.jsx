import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ItineraryView, { loadPlan } from '../components/results/ItineraryPlan';

/** /itinerary — the latest plan Safar made, full page, with Download PDF. */
export default function ItineraryPage() {
  const navigate = useNavigate();
  const [plan, setPlan] = useState(loadPlan);

  // a newer plan made in another tab shows up here too
  useEffect(() => {
    const onStorage = (e) => { if (e.key === 'nura.itinerary') setPlan(loadPlan()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  if (!plan?.days?.length) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-forest-950 px-6 text-center text-white">
        <div>
          <p className="text-[15px] text-white/80">No itinerary yet.</p>
          <p className="mt-1 text-[13px] text-white/45">Ask Safar something like “Varanasi ki 5 din ki itinerary, 20 hazar budget”.</p>
          <div className="mt-5 flex justify-center gap-2">
            <Link to="/voice" className="rounded-full bg-brass-400 px-4 py-2 text-[13px] font-medium text-forest-950">Talk to Safar</Link>
            <Link to="/chat" className="rounded-full border border-white/10 px-4 py-2 text-[13px] text-white/70">Chat</Link>
          </div>
        </div>
      </div>
    );
  }
  return <ItineraryView plan={plan} onBack={() => (window.history.length > 1 ? navigate(-1) : window.close())} />;
}
