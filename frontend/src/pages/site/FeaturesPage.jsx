import React from 'react';
import {
  BedDouble, Bell, Bus, Car, CloudSun, Compass, FileLock2, History, Landmark, Languages, ListChecks, Map, Mic,
  Palette, Plane, Rotate3d, ShieldAlert, ShieldCheck, Sparkles, Star, Ticket, TrainFront, Wallet,
} from 'lucide-react';
import { PageShell } from '../../components/explore/ui';
import { Band, CTABand, Eyebrow, FeatureTile, H2, Lead, PageHero, ZestLink, GhostLink } from '../../components/site/blocks';
import { IMG } from '../../components/brand/media';

/* /features — everything Safar does, grouped by trip stage. Each tile says what it is and one thing to try. */

const GROUPS = [
  {
    key: 'discover', eyebrow: 'Discover', title: 'Find the place.',
    lead: 'Browse India by state, interest and month, or let Safar suggest somewhere in season.',
    items: [
      { icon: Compass, title: 'Things to do in India', body: 'Destinations, sights and experiences with tips, best months and photos.', to: '/things-to-do' },
      { icon: Sparkles, title: 'Hidden gems', body: 'Underrated places shared by travellers, with live location, photos, safety checks and local insights.', to: '/hidden-gems', dark: true },
      { icon: Rotate3d, title: '360° live guide', body: 'Look around a place in 360° and ask about what you see before you book.', to: '/360-guide' },
      { icon: Star, title: 'Reviews & facts', body: 'Tripadvisor ratings and recent reviews, plus opening hours and entry fees from open data.', say: ['Amber Fort worth it hai?'] },
      { icon: Palette, title: 'Local culture', body: 'Festivals in your travel month, dishes to try, crafts and music, for every state.', say: ['Odisha mein kya khaana chahiye?'] },
    ],
  },
  {
    key: 'plan', eyebrow: 'Plan', title: 'Plan it in one conversation.',
    lead: 'Tell Safar your dates, group and budget. It checks live trains, flights, stays and weather, and builds the trip.',
    items: [
      { icon: ListChecks, title: 'Day-by-day itinerary', body: 'Paced to your group and budget, on its own page with a PDF to download.', say: ['5 din Kerala, 30 hazar budget'] },
      { icon: TrainFront, title: 'Trains', body: 'Search trains, seat availability, official fares and schedules with live IRCTC data.', say: ['Delhi se Jaipur kal ki trains'] },
      { icon: Plane, title: 'Flights', body: 'Flight options and live status for longer journeys.', say: ['Mumbai to Goa flights Friday'] },
      { icon: BedDouble, title: 'Stays', body: 'Hostels, homestays and hotels near where you’ll be, compared per person per night.', say: ['Rishikesh mein sasta homestay'] },
      { icon: Wallet, title: 'Budget optimiser', body: 'Splits your budget across travel, stays and activities, and flags where you can save.', say: ['20 hazar mein Manali ho jayega?'] },
      { icon: CloudSun, title: 'Weather & best season', body: 'Forecasts up to 14 days, the best months to go and what to pack.', say: ['Spiti kab jaana best hai?'] },
    ],
  },
  {
    key: 'go', eyebrow: 'On the trip', title: 'Then it comes with you.',
    lead: 'The same Safar helps on the road: getting around, timings and alerts.',
    items: [
      { icon: Bell, title: 'Trip alerts', body: 'Weather on your dates, a train’s live delay and a flight’s status, the day before.', say: ['Kal ke liye alerts check karo'] },
      { icon: Car, title: 'Cab to the hotel', body: 'Uber and Ola open with pickup and drop filled in, plus Rapido and typical fares.', say: ['Station se hotel cab'] },
      { icon: Bus, title: 'Local buses & routes', body: 'Bus route numbers, the nearest stop on a map, and how to get around a city cheaply.', say: ['Lucknow station se sasta kaise ghumein'] },
      { icon: Map, title: 'Live maps', body: 'Sights, food, stays, ATMs or bus stops on a map, with your own location.', say: ['Paas mein ATM dikhao'] },
      { icon: Landmark, title: 'Timing', body: 'Best time of day for each sight: sunrise, aarti, opening hours and crowds.', say: ['Taj Mahal kab jaaun?'] },
      { icon: Ticket, title: 'Booking links', body: 'Confirms the details, then opens the official site pre-filled. Safar never takes payment.', say: ['Yeh train book karo'] },
    ],
  },
  {
    key: 'safe', eyebrow: 'Safety & documents', title: 'Looked after, the whole way.',
    lead: 'Help in an emergency, a translator in your pocket and your documents on your phone.',
    items: [
      { icon: ShieldAlert, title: 'SOS', body: 'Say you’re in trouble and Safar opens emergency help first: 112, nearest police and hospital.', say: ['Koi peecha kar raha hai'], dark: true },
      { icon: ShieldCheck, title: 'Safety check', body: 'Area safety tips, emergency numbers and, for hidden gems, travellers’ own safety ratings.', say: ['Is Kasol safe for solo women?'] },
      { icon: Languages, title: 'Interpreter & phrasebook', body: 'Live two-way interpreting with a local, and ready phrases you can play out loud.', say: ['Tamil mein auto wale se baat karo'] },
      { icon: FileLock2, title: 'Document vault', body: 'Tickets, IDs and bills encrypted with your passcode, stored only on this device.', to: '/vault' },
      { icon: ListChecks, title: 'Trip checklist', body: 'Permits like ILP, altitude advice, packing and apps, to tick off before you leave.', say: ['Ladakh checklist banao'] },
      { icon: History, title: 'Remembers you', body: 'Log in and your chats, voice calls and trips are saved across devices.', to: '/auth?mode=signup' },
    ],
  },
];

export default function FeaturesPage() {
  return (
    <PageShell search={false}>
      <PageHero eyebrow="Features" title={<>Everything a trip needs, <span className="text-pine-500">by voice or chat.</span></>}
        sub="From finding a quiet valley to the cab at the station: Safar searches live trains, stays and weather, builds the plan, and stays with you on the road. In Hindi, Hinglish, English and more."
        image={IMG.keralaHouseboat(1600)} imageAlt="A houseboat on the Kerala backwaters"
        actions={<><ZestLink to="/chat">Start planning</ZestLink><GhostLink to="/voice"><Mic size={15} /> Talk live</GhostLink></>} />

      <nav className="mx-auto mt-14 flex max-w-[1240px] flex-wrap gap-2 px-5 sm:px-8">
        {GROUPS.map((g) => (
          <a key={g.key} href={`#${g.key}`} className="rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13.5px] font-light text-pine-700 hover:border-pine-900/40">{g.eyebrow}</a>
        ))}
      </nav>

      {GROUPS.map((g) => (
        <Band key={g.key} id={g.key} className="scroll-mt-24 !mt-20 md:!mt-24">
          <div className="mb-10 grid gap-4 md:grid-cols-[1fr_1fr] md:items-end">
            <div><Eyebrow>{g.eyebrow}</Eyebrow><H2>{g.title}</H2></div>
            <Lead>{g.lead}</Lead>
          </div>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {g.items.map((it) => <FeatureTile key={it.title} {...it} />)}
          </div>
        </Band>
      ))}

      <CTABand title="Plan your next trip in one conversation." sub="Two free conversations without signing up."
        primary={{ to: '/chat', label: 'Start planning' }} secondary={{ to: '/voice-agent', label: 'How the voice agent works' }} />
    </PageShell>
  );
}
