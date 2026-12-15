import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

/**
 * StreetViewer — free, walkable street-level imagery (Mapillary, mapillary-js v4).
 *
 * Like Street View: drag to look around, click arrows on the road to walk.
 * The voice guide drives it too, through the handle Immersive360 holds:
 *   turn(action, degrees) · go('forward' | 'back') · where()
 * Every move reports { id, lat, lng, heading } through onMove, which the voice
 * page forwards to the server so Safar is shown the picture at the new spot.
 *
 * Needs VITE_MAPILLARY_TOKEN (a free client token; client tokens are meant for the browser).
 */
const VERSION = '4.1.2';
const CSS = `https://unpkg.com/mapillary-js@${VERSION}/dist/mapillary.css`;
const JS = `https://unpkg.com/mapillary-js@${VERSION}/dist/mapillary.js`;

export const MAPILLARY_TOKEN = import.meta.env.VITE_MAPILLARY_TOKEN || '';

let loader;
function loadMapillary() {
  if (window.mapillary) return Promise.resolve(window.mapillary);
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = CSS;
      document.head.appendChild(link);
      const s = document.createElement('script');
      s.src = JS;
      s.onload = () => resolve(window.mapillary);
      s.onerror = (e) => { loader = null; reject(e); };
      document.head.appendChild(s);
    });
  }
  return loader;
}

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const compass = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

const StreetViewer = forwardRef(function StreetViewer({ imageId, onMove, className = '' }, ref) {
  const hostRef = useRef(null);
  const viewerRef = useRef(null);
  const libRef = useRef(null);
  const posRef = useRef(null);
  const [state, setState] = useState('loading'); // loading | ready | failed

  useEffect(() => {
    if (!imageId || !MAPILLARY_TOKEN) return undefined;
    let cancelled = false;
    setState('loading');
    loadMapillary().then((lib) => {
      if (cancelled || !hostRef.current) return;
      libRef.current = lib;
      if (viewerRef.current) {
        viewerRef.current.moveTo(String(imageId)).catch(() => {});
        return;
      }
      const viewer = new lib.Viewer({
        accessToken: MAPILLARY_TOKEN,
        container: hostRef.current,
        imageId: String(imageId),
        component: { cover: false },
      });
      viewer.on('image', async (e) => {
        const img = e.image;
        let heading = img.compassAngle ?? null;
        try { heading = await viewer.getBearing(); } catch { /* keep camera angle */ }
        posRef.current = { id: img.id, lat: img.lngLat?.lat, lng: img.lngLat?.lng, heading };
        if (!cancelled) {
          setState('ready');
          onMove?.(posRef.current);
        }
      });
      viewerRef.current = viewer;
    }).catch(() => !cancelled && setState('failed'));
    return () => { cancelled = true; };
  }, [imageId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    try { viewerRef.current?.remove(); } catch { /* gone */ }
    viewerRef.current = null;
  }, []);

  const walkRef = useRef(0); // bumps to cancel a walk in progress

  useImperativeHandle(ref, () => {
    const where = async () => {
      const v = viewerRef.current;
      if (!v || !posRef.current) return null;
      let heading = posRef.current.heading;
      try { heading = await v.getBearing(); } catch { /* last known */ }
      return { ...posRef.current, heading, facing: heading == null ? undefined : compass(heading) };
    };
    return {
    where,
    /** Walk through a list of captures, one every `ms`; each arrival reports onMove (so Safar sees it). */
    walk(steps, ms = 3500, onStep) {
      const v = viewerRef.current;
      if (!v) return { unavailable: 'The street view is still loading.' };
      const run = ++walkRef.current;
      (async () => {
        for (let i = 0; i < steps.length; i += 1) {
          if (run !== walkRef.current) return; // a newer command took over
          try { await v.moveTo(String(steps[i].id)); } catch { /* skip a missing capture */ }
          onStep?.(i, steps.length, steps[i]);
          await new Promise((r) => setTimeout(r, ms));
        }
      })();
      return { walking: true, steps: steps.length, seconds: Math.round((steps.length * ms) / 1000) };
    },
    stopWalk() { walkRef.current += 1; },
    async go(dir) {
      const v = viewerRef.current;
      const lib = libRef.current;
      if (!v || !lib) return { unavailable: 'The street view is still loading.' };
      const N = lib.NavigationDirection;
      const tries = dir === 'back' ? [N.StepBackward, N.Prev] : [N.StepForward, N.Next];
      for (const d of tries) {
        try {
          await v.moveDir(d);
          const at = await where();
          return { done: true, walked: dir, ...at };
        } catch { /* no road that way; try the sequence */ }
      }
      return { done: false, note: `There is no captured road ${dir === 'back' ? 'behind' : 'ahead'} from here.` };
    },
    async turn(action, degrees) {
      const v = viewerRef.current;
      if (!v) return { unavailable: 'The street view is still loading.' };
      const deg = Math.max(10, Math.min(Number(degrees) || 45, 180));
      try {
        if (action === 'left' || action === 'right') {
          const [x, y] = await v.getCenter();
          v.setCenter([(((x + (action === 'left' ? -deg : deg) / 360) % 1) + 1) % 1, y]);
        } else if (action === 'up' || action === 'down') {
          const [x, y] = await v.getCenter();
          v.setCenter([x, Math.max(0.15, Math.min(0.85, y + (action === 'up' ? -0.08 : 0.08)))]);
        } else if (action === 'zoom_in' || action === 'zoom_out') {
          const z = await v.getZoom();
          v.setZoom(Math.max(0, Math.min(3, z + (action === 'zoom_in' ? 0.8 : -0.8))));
        } else if (action === 'reset') {
          v.setCenter([0.5, 0.5]);
          v.setZoom(0);
        } else {
          return { done: true, note: 'Street view does not spin; nothing to pause.' };
        }
      } catch {
        return { unavailable: 'The street view could not turn just then.' };
      }
      const at = await where();
      return { done: true, action, ...at };
    },
    };
  }, []);

  return (
    <div className={`relative h-full w-full bg-forest-950 ${className}`}>
      <div ref={hostRef} className="absolute inset-0" />
      {state === 'loading' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-white/5">
          <div className="h-full w-1/3 animate-[loadbar_1.4s_ease-in-out_infinite] bg-brass-400/70" />
        </div>
      )}
      {state === 'failed' && (
        <div className="absolute inset-0 grid place-items-center text-[13px] text-white/50">Street view couldn't load.</div>
      )}
    </div>
  );
});

export default StreetViewer;
