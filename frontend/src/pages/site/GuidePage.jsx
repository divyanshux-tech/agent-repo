import React from 'react';
import { Link } from 'react-router-dom';
import {
  Camera, Clock, Footprints, Images, Mic, Move, Rotate3d, ScanEye, Route, Sparkles, Sunrise,
} from 'lucide-react';
import { PageShell, Photo, Rail } from '../../components/explore/ui';
import { Band, CTABand, Eyebrow, FeatureTile, H2, Lead, PageHero, Steps, TryLines, ZestLink, GhostLink } from '../../components/site/blocks';
import { CREDITS, IMG } from '../../components/brand/media';
import { DESTINATIONS, linkTo } from '../../data/india';

/* /360-guide — the live 360° guide explained: what it is, what you can say, where the imagery comes from. */

const CAN = [
  { icon: Rotate3d, title: 'Stand inside the place', body: 'Full 360° views where they exist, and sharp photos of each named sight where they don’t. Safar always says which one you’re looking at.', say: ['Mujhe Hampi dikhao'] },
  { icon: Move, title: 'Turn, zoom, move on', body: 'Look left, right, up, zoom in, or jump to the next viewpoint, just by asking.', say: ['Thoda left dikhao', 'Next view'] },
  { icon: ScanEye, title: 'Ask “what is that?”', body: 'Safar sees the same picture you do and matches it with what is really nearby, with distance and direction.', say: ['Yeh building kya hai?'] },
  { icon: Footprints, title: 'Walk the streets', body: 'Street-level imagery lets you walk a ghat or a bazaar step by step, and Safar narrates the way.', say: ['Ghat pe walk karao', 'Tulsi Ghat tak le chalo'] },
  { icon: Route, title: 'A guided tour', body: 'Stop by stop through the best views, with one story and one detail at each, until you say stop.', say: ['Is jagah ka tour karao'] },
  { icon: Sunrise, title: 'When to really go', body: 'Best time of day for light and crowds, sunrise and sunset, aarti timings and the best months.', say: ['Kab jaana best hai?'] },
];

const HOW = [
  { icon: Mic, title: 'Name a place', body: 'Say or type any place in India: a city, a fort, a trek, a ghat.' },
  { icon: Rotate3d, title: 'It opens on screen', body: 'Safar finds the best viewpoints and opens the first one, 360° first.' },
  { icon: Sparkles, title: 'Look and ask', body: 'Turn around, switch views, ask about anything you see.' },
  { icon: Clock, title: 'Then plan it', body: 'Weather, season, packing, trains and stays, in the same conversation.' },
];

const START = ['Varanasi', 'Hampi', 'Jaisalmer', 'Leh', 'Udaipur', 'Munnar', 'Darjeeling', 'Khajuraho', 'Rishikesh', 'Pondicherry'];

export default function GuidePage() {
  const picks = START.map((n) => DESTINATIONS.find((d) => d.name === n)).filter(Boolean);
  return (
    <PageShell search={false}>
      <PageHero eyebrow="360° live guide" title={<>See it before you go, <span className="text-pine-500">with a guide beside you.</span></>}
        sub="Open any place in India in 360° and talk to Safar about what you see. It turns the view when you ask, tells you what that building is, walks you down the lane, and then helps you plan the trip."
        image={IMG.varanasiGhats(1600)} imageAlt="The ghats of Varanasi from the Ganga" credit={CREDITS.varanasiGhats}
        actions={<><ZestLink to="/360">Open the VR tours</ZestLink><GhostLink to="/voice?place=Varanasi">Try it with Varanasi</GhostLink><GhostLink to="/voice"><Mic size={15} /> Open voice guide</GhostLink></>} />

      <Band>
        <div className="mb-10 max-w-[680px]">
          <Eyebrow>What you can do</Eyebrow>
          <H2>A real guide, not a slideshow.</H2>
        </div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {CAN.map((c, i) => <FeatureTile key={c.title} {...c} dark={i === 0} />)}
        </div>
      </Band>

      <Band>
        <div className="mb-10 max-w-[680px]">
          <Eyebrow>How it works</Eyebrow>
          <H2>Four steps, all by voice.</H2>
        </div>
        <Steps items={HOW} />
      </Band>

      <Band>
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <Eyebrow>Places to start</Eyebrow>
            <H2>Pick one and look around.</H2>
          </div>
        </div>
        <Rail itemWidth={260}>
          {picks.map((d) => (
            <Link key={d.slug} to={linkTo.see360(d.name)} className="group block">
              <div className="relative overflow-hidden rounded-[26px]">
                <Photo item={d} width={500} className="aspect-[3/4]" imgClassName="transition-transform duration-700 group-hover:scale-105" />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-pine-950/75 to-transparent" />
                <span className="frost absolute right-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] text-white"><Rotate3d size={12} /> 360°</span>
                <div className="absolute inset-x-4 bottom-4 text-white">
                  <div className="text-[12.5px] font-light text-white/75">{d.state}</div>
                  <div className="font-heading text-[22px] font-medium tracking-[-0.045em]">{d.name}</div>
                </div>
              </div>
            </Link>
          ))}
        </Rail>
      </Band>

      <Band>
        <div className="grid gap-10 rounded-[36px] bg-white p-8 md:p-12 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <Eyebrow>Honest about the imagery</Eyebrow>
            <H2 className="!text-[28px] md:!text-[38px]">Real places, real pictures.</H2>
            <Lead className="mt-4">
              Safar never passes off a photo as a 360°. Each view is tagged, and the guide says what kind it is.
            </Lead>
          </div>
          <ul className="space-y-4">
            {[
              [Rotate3d, 'True 360° panoramas', 'Freely licensed spherical photos from Wikimedia Commons and curated virtual tours.'],
              [Footprints, 'Street-level imagery', 'Walkable street views from Mapillary’s open, community-captured imagery.'],
              [Images, 'Photos of named sights', 'When there is no 360°, the lead photo of each landmark’s Wikipedia article, credited on screen.'],
              [Camera, 'Travellers’ own photos', 'Hidden gems come with photos from the traveller who shared them, shown on the gem’s page and in Safar’s answers.'],
            ].map(([Icon, t, b]) => (
              <li key={t} className="flex gap-4 rounded-[22px] bg-meadow-50 p-5">
                <Icon size={20} strokeWidth={1.5} className="mt-0.5 shrink-0 text-pine-700" />
                <div><div className="font-heading text-[16.5px] font-medium tracking-[-0.025em]">{t}</div><p className="mt-1 text-[13.5px] font-light leading-[1.55] text-pine-600">{b}</p></div>
              </li>
            ))}
          </ul>
        </div>
      </Band>

      <Band>
        <Eyebrow>Try saying</Eyebrow>
        <TryLines mode="voice" lines={['Mujhe Kalpa dekhna hai', 'Show me Hawa Mahal in 360', 'Rohtas fort ka darwaza dikhao', 'Galiyon mein ghumao', 'Yeh mandir kis ne banaya?']} />
      </Band>

      <CTABand title="Your next trip starts with a look around." sub="Works in Hindi, Hinglish, English and other Indian languages, on your phone or laptop."
        primary={{ to: '/voice', label: 'Open the 360° guide' }} secondary={{ to: '/destinations', label: 'Browse destinations' }} />
    </PageShell>
  );
}
