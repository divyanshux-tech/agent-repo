import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Mic, MessageSquare } from 'lucide-react';
import { Reveal } from '../fx/Motion';

/* Building blocks for the public explainer pages (Destinations, Hidden gems, 360° guide, Voice, Features).
   Same "sage & lime" look as the homepage: meadow paper, pine ink, one lime accent, photos in soft frames,
   medium tight headings and light body text. */

export const Eyebrow = ({ children, light = false }) => (
  <div className={`mb-4 flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.2em] ${light ? 'text-white/70' : 'text-pine-500'}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${light ? 'bg-zest-400' : 'bg-pine-700'}`} />
    {children}
  </div>
);

export const H1 = ({ children, light = false, className = '' }) => (
  <h1 className={`font-heading text-[42px] font-light leading-[1] tracking-[-0.05em] md:text-[68px] ${light ? 'text-white' : 'text-pine-950'} ${className}`}>
    {children}
  </h1>
);

export const H2 = ({ children, light = false, className = '' }) => (
  <h2 className={`font-heading text-[30px] font-light leading-[1.05] tracking-[-0.045em] md:text-[44px] ${light ? 'text-white' : 'text-pine-950'} ${className}`}>
    {children}
  </h2>
);

export const Lead = ({ children, light = false, className = '' }) => (
  <p className={`text-[16.5px] font-light leading-[1.65] md:text-[18px] ${light ? 'text-white/75' : 'text-pine-600'} ${className}`}>{children}</p>
);

export const ZestLink = ({ to, children, className = '' }) => (
  <Link to={to} className={`group btn-zest py-1.5 pl-5 pr-1.5 text-[14px] font-medium ${className}`}>
    {children}
    <span className="arrow-dot h-9 w-9"><ArrowUpRight size={16} strokeWidth={1.75} /></span>
  </Link>
);

export const GhostLink = ({ to, children, light = false, className = '' }) => (
  <Link to={to} className={`inline-flex items-center gap-2 rounded-full border px-5 py-3 text-[14px] font-medium transition-colors ${
    light ? 'border-white/25 text-white hover:bg-white/10' : 'border-pine-900/15 bg-white text-pine-900 hover:border-pine-900/40'} ${className}`}>
    {children}
  </Link>
);

/** Page opening: words on the left, a framed photo on the right (or below on phones). */
export const PageHero = ({ eyebrow, title, sub, image, imageAlt = '', credit, actions, aside }) => (
  <section className="mx-auto max-w-[1240px] px-5 pt-10 sm:px-8 md:pt-16">
    <div className="grid items-end gap-10 lg:grid-cols-[1.05fr_1fr]">
      <Reveal>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <H1>{title}</H1>
        {sub && <Lead className="mt-6 max-w-[560px]">{sub}</Lead>}
        {actions && <div className="mt-8 flex flex-wrap items-center gap-3">{actions}</div>}
      </Reveal>
      <Reveal delay={0.1}>
        {aside || (image && (
          <figure className="relative overflow-hidden rounded-[32px] border border-white/80 shadow-[0_30px_80px_-40px_rgba(11,22,16,0.5)]">
            <img src={image} alt={imageAlt} className="aspect-[4/3] w-full object-cover" />
            {credit && (
              <a href={credit.href} target="_blank" rel="noreferrer" className="absolute bottom-3 right-3 rounded-full bg-black/45 px-2.5 py-1 text-[10.5px] text-white/85 backdrop-blur">
                {credit.text}
              </a>
            )}
          </figure>
        ))}
      </Reveal>
    </div>
  </section>
);

export const Band = ({ children, className = '', id }) => (
  <section id={id} className={`mx-auto mt-24 max-w-[1240px] px-5 sm:px-8 md:mt-32 ${className}`}>{children}</section>
);

/** Numbered steps in a row. */
export const Steps = ({ items }) => (
  <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
    {items.map((s, i) => (
      <Reveal key={s.title} delay={i * 0.06}>
        <li className="h-full rounded-[26px] border border-pine-900/10 bg-white p-6">
          <div className="flex items-center justify-between">
            <span className="font-heading text-[13px] font-light tabular-nums text-pine-500">{String(i + 1).padStart(2, '0')}</span>
            {s.icon && <s.icon size={20} strokeWidth={1.5} className="text-pine-700" />}
          </div>
          <h3 className="mt-6 font-heading text-[20px] font-medium tracking-[-0.035em] text-pine-950">{s.title}</h3>
          <p className="mt-2 text-[14px] font-light leading-[1.6] text-pine-600">{s.body}</p>
        </li>
      </Reveal>
    ))}
  </ol>
);

/** A feature tile with an icon, a short explanation and "try saying" lines. */
export const FeatureTile = ({ icon: Icon, title, body, say = [], to, dark = false }) => {
  const inner = (
    <div className={`flex h-full flex-col rounded-[26px] p-6 transition-colors ${dark ? 'bg-pine-900 text-white hover:bg-pine-800' : 'border border-pine-900/10 bg-white hover:border-pine-900/30'}`}>
      {Icon && (
        <span className={`grid h-11 w-11 place-items-center rounded-2xl ${dark ? 'bg-zest-400 text-pine-950' : 'bg-meadow-100 text-pine-800'}`}>
          <Icon size={19} strokeWidth={1.6} />
        </span>
      )}
      <h3 className={`mt-5 font-heading text-[19px] font-medium tracking-[-0.035em] ${dark ? 'text-white' : 'text-pine-950'}`}>{title}</h3>
      <p className={`mt-2 text-[14px] font-light leading-[1.6] ${dark ? 'text-white/70' : 'text-pine-600'}`}>{body}</p>
      {say.length > 0 && (
        <div className="mt-auto space-y-1.5 pt-5">
          {say.map((s) => (
            <div key={s} className={`rounded-2xl px-3 py-2 text-[12.5px] font-light ${dark ? 'bg-white/[0.07] text-white/80' : 'bg-meadow-100 text-pine-700'}`}>“{s}”</div>
          ))}
        </div>
      )}
    </div>
  );
  return to ? <Link to={to} className="block h-full">{inner}</Link> : inner;
};

/** Things to try: each opens the chat or the voice agent with the line pre-filled. */
export const TryLines = ({ lines, mode = 'chat', light = false }) => (
  <div className="flex flex-wrap gap-2">
    {lines.map((l) => (
      <Link key={l} to={mode === 'voice' ? `/voice?q=${encodeURIComponent(l)}` : `/chat?q=${encodeURIComponent(l)}`}
        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13.5px] font-light transition-colors ${
          light ? 'border-white/20 text-white/85 hover:bg-white/10' : 'border-pine-900/15 bg-white text-pine-700 hover:border-pine-900/40'}`}>
        {mode === 'voice' ? <Mic size={14} /> : <MessageSquare size={14} />} {l}
      </Link>
    ))}
  </div>
);

/** Closing call to action on a dark pine panel. */
export const CTABand = ({ title, sub, primary, secondary }) => (
  <Band>
    <div className="relative overflow-hidden rounded-[36px] bg-pine-950 px-6 py-14 text-center md:px-16 md:py-20">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_50%_0%,rgba(215,238,78,0.18),transparent_70%)]" />
      <div className="relative">
        <H2 light className="mx-auto max-w-[760px]">{title}</H2>
        {sub && <Lead light className="mx-auto mt-5 max-w-[560px]">{sub}</Lead>}
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          {primary && <ZestLink to={primary.to}>{primary.label}</ZestLink>}
          {secondary && <GhostLink light to={secondary.to}>{secondary.label}</GhostLink>}
        </div>
      </div>
    </div>
  </Band>
);

/** A label + value fact, used in stat rows. */
export const Stat = ({ value, label }) => (
  <div>
    <div className="font-heading text-[40px] font-light leading-none tracking-[-0.05em] text-pine-950 md:text-[52px]">{value}</div>
    <div className="mt-2 text-[13px] font-light text-pine-500">{label}</div>
  </div>
);
