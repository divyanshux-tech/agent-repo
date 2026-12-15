import React from 'react';
import {
  BedDouble, Car, FileLock2, Languages, ListChecks, Mic, MicOff, Rotate3d, ShieldAlert, Sparkles, TrainFront,
  Lock, Volume2, Hand,
} from 'lucide-react';
import { PageShell } from '../../components/explore/ui';
import { Band, CTABand, Eyebrow, FeatureTile, H1, H2, Lead, Steps, TryLines, ZestLink, GhostLink } from '../../components/site/blocks';
import { Reveal, VoiceBars } from '../../components/fx/Motion';

/* /voice-agent — the live voice agent explained: languages, what it can do, how a call works, privacy. */

const LANGS = ['Hindi', 'Hinglish', 'English', 'தமிழ்', 'తెలుగు', 'বাংলা', 'मराठी', 'ગુજરાતી', 'ಕನ್ನಡ', 'മലയാളം', 'ਪੰਜਾਬੀ'];

const CAN = [
  { icon: Rotate3d, title: 'Live 360° guide', body: 'Opens the place on screen and guides you around it, turning the view when you ask.', say: ['Hampi dikhao'] },
  { icon: TrainFront, title: 'Trains, live', body: 'Live running status, PNR, seat availability, fares and schedules from IRCTC data. It never reads your PNR aloud.', say: ['Meri train kahan hai?'] },
  { icon: BedDouble, title: 'Plan the whole trip', body: 'Day-by-day itinerary on your budget, stays, routes and weather, with a PDF to keep.', say: ['5 din Varanasi, 20 hazar budget'] },
  { icon: Sparkles, title: 'Hidden gems', body: 'Underrated places travellers shared, with their safety checks and local tips.', say: ['Shillong ke paas hidden gems'] },
  { icon: Languages, title: 'Interpreter mode', body: 'Talk to a local in their language. Safar translates both ways, out loud, and warns you about odd fares.', say: ['Tamil mein translate karo'] },
  { icon: ShieldAlert, title: 'SOS in one sentence', body: 'If you’re in danger, lost or followed, it opens emergency help first and stays with you. 112 works everywhere.', say: ['Mujhe madad chahiye'] },
  { icon: Car, title: 'Cab to the hotel', body: 'Uber and Ola open with pickup and drop filled in, plus typical fares. You confirm in the app.', say: ['Station se hotel tak cab'] },
  { icon: ListChecks, title: 'Before you leave', body: 'Permits, altitude, packing and apps as a checklist, plus weather and delay alerts the day before.', say: ['Spiti ke liye checklist'] },
  { icon: FileLock2, title: 'Your documents', body: 'Opens a ticket or ID from your on-device vault when you ask, and never reads numbers aloud.', say: ['Meri ticket dikhao'] },
];

const HOW = [
  { icon: Mic, title: 'Tap the orb', body: 'Your browser asks for the mic once. Talk normally; there’s no wake word.' },
  { icon: Volume2, title: 'Talk like a friend', body: 'Switch languages mid-sentence, change your mind, cut it off. It listens.' },
  { icon: Sparkles, title: 'Cards appear', body: 'Only the card for what you asked: a train, a map, a stay, a view.' },
  { icon: Hand, title: 'Carry on in chat', body: 'Your conversation is saved, so you can pick it up later by text.' },
];

export default function VoiceAgentPage() {
  return (
    <PageShell search={false}>
      <section className="mx-auto max-w-[1240px] px-5 pt-10 sm:px-8 md:pt-16">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.05fr]">
          <Reveal>
            <Eyebrow>Voice agent</Eyebrow>
            <H1>Talk the way you talk <span className="text-pine-500">to a friend.</span></H1>
            <Lead className="mt-6 max-w-[520px]">
              Safar is a live voice travel companion that understands Hindi, Hinglish, English and other Indian languages.
              Ask about a place, a train or a budget and it answers out loud, shows what matters on screen, and remembers
              your group, dates and budget the whole way.
            </Lead>
            <div className="mt-8 flex flex-wrap gap-3">
              <ZestLink to="/voice">Talk to Safar</ZestLink>
              <GhostLink to="/chat">Prefer typing? Chat</GhostLink>
            </div>
            <div className="mt-8 flex flex-wrap gap-2">
              {LANGS.map((l) => <span key={l} className="rounded-full border border-pine-900/15 bg-white px-3 py-1.5 text-[13px] font-light text-pine-700">{l}</span>)}
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="relative overflow-hidden rounded-[34px] bg-pine-950 p-6 text-white md:p-8">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_80%_0%,rgba(215,238,78,0.18),transparent_70%)]" />
              <div className="relative">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-zest-400 text-pine-950"><Mic size={17} /></span>
                    <span className="text-[14px]">Live conversation</span>
                  </div>
                  <VoiceBars className="h-5 text-zest-400" bars={6} />
                </div>
                <div className="mt-5 space-y-3 text-[14px] font-light leading-relaxed">
                  <p className="ml-auto max-w-[78%] rounded-[20px] rounded-br-md bg-zest-400 px-4 py-2.5 text-pine-950">Kal Indore ja raha hoon, train mein seat milegi?</p>
                  <p className="max-w-[84%] rounded-[20px] rounded-bl-md bg-white/[0.08] px-4 py-2.5">Dekhti hoon… haan, kal ki do trains mein 3AC available hai. Screen pe dikha diya hai.</p>
                  <p className="ml-auto max-w-[78%] rounded-[20px] rounded-br-md bg-zest-400 px-4 py-2.5 text-pine-950">Wahan ke paas koi hidden gem?</p>
                  <p className="max-w-[84%] rounded-[20px] rounded-bl-md bg-white/[0.08] px-4 py-2.5">Mandu! Indore se 95 km, Jahaz Mahal aur Roopmati ka pavilion. Monsoon mein sabse sundar lagta hai.</p>
                </div>
                <p className="mt-5 text-[11.5px] font-light text-white/45">Illustrative example. Real answers use live train data and what travellers shared.</p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <Band>
        <div className="mb-10 max-w-[680px]">
          <Eyebrow>What it can do</Eyebrow>
          <H2>One voice for the whole trip.</H2>
          <Lead className="mt-4">The same Safar runs the chat and the voice agent, with the same tools behind both.</Lead>
        </div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {CAN.map((c, i) => <FeatureTile key={c.title} {...c} dark={i === 0} />)}
        </div>
      </Band>

      <Band>
        <div className="mb-10 max-w-[680px]">
          <Eyebrow>How a call works</Eyebrow>
          <H2>No menus. Just talk.</H2>
        </div>
        <Steps items={HOW} />
      </Band>

      <Band>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            [MicOff, 'The mic is on only while the orb is on', 'Tap it again to stop. Nothing is recorded in the background.'],
            [Lock, 'Numbers stay private', 'PNRs, ID and passport numbers are never read out loud.'],
            [FileLock2, 'Documents stay on your phone', 'The vault is encrypted with your passcode and kept on this device.'],
          ].map(([Icon, t, b]) => (
            <div key={t} className="rounded-[26px] bg-white p-7">
              <Icon size={21} strokeWidth={1.5} className="text-pine-700" />
              <h3 className="mt-5 font-heading text-[19px] font-medium tracking-[-0.035em]">{t}</h3>
              <p className="mt-2 text-[14px] font-light leading-[1.6] text-pine-600">{b}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band>
        <Eyebrow>Try saying</Eyebrow>
        <TryLines mode="voice" lines={['Mujhe Kalpa dekhna hai', 'Goa mein 3 din, 15 hazar budget', 'PNR status check karo', 'Kal Manali ka mausam kaisa hai?', 'Ladakh ke liye permit chahiye kya?']} />
      </Band>

      <CTABand title="Say hello. Safar is listening." sub="Two free conversations without signing up. Log in to keep your history and trips across devices."
        primary={{ to: '/voice', label: 'Start talking' }} secondary={{ to: '/features', label: 'See all features' }} />
    </PageShell>
  );
}
