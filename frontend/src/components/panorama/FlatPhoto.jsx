import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

/**
 * FlatPhoto — a wide or ordinary photo shown full screen, the honest way.
 *
 * Projecting a flat photo onto a 3D sphere (what Pannellum does) distorts it
 * and drags into black past its edges. Here the photo simply fills the screen:
 * drag to pan, zoom in/out, and a slow side-to-side drift (the "panoramic"
 * look) until the user touches it. The photo always covers the screen, so
 * there is never a black edge.
 *
 * Large Wikimedia originals (50+ MP) are swapped for a 3840 px rendition so
 * they decode quickly; if that rendition does not exist, the original is used.
 */
const DRIFT_PX_PER_S = 14;
const MAX_ZOOM = 3;

export function commonsThumb(url, width = 3840) {
  const m = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f])\/([0-9a-f]{2})\/([^/?#]+)$/.exec(url || '');
  if (!m) return null;
  const [, a, ab, name] = m;
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${a}/${ab}/${name}/${width}px-${name}`;
}

const FlatPhoto = forwardRef(function FlatPhoto({ src, preview, onLoad, onError, onDrift }, ref) {
  const boxRef = useRef(null);
  const imgRef = useRef(null);
  const view = useRef({ x: 0, y: 0, zoom: 1, dir: -1 });
  const drag = useRef(null);
  const [url, setUrl] = useState(() => commonsThumb(src) || src);
  const [ready, setReady] = useState(false);
  const [drifting, setDrifting] = useState(true);
  const driftRef = useRef(true);

  useEffect(() => { setUrl(commonsThumb(src) || src); setReady(false); }, [src]);

  /* size of the photo on screen at the current zoom (covers the box) and the limits of panning */
  const geometry = useCallback(() => {
    const box = boxRef.current;
    const img = imgRef.current;
    if (!box || !img?.naturalWidth) return null;
    const bw = box.clientWidth;
    const bh = box.clientHeight;
    const cover = Math.max(bw / img.naturalWidth, bh / img.naturalHeight);
    const scale = cover * view.current.zoom;
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    return { bw, bh, w, h, minX: bw - w, minY: bh - h };
  }, []);

  const apply = useCallback(() => {
    const g = geometry();
    const img = imgRef.current;
    if (!g || !img) return;
    const v = view.current;
    v.x = Math.min(0, Math.max(g.minX, v.x));
    v.y = Math.min(0, Math.max(g.minY, v.y));
    img.style.width = `${g.w}px`;
    img.style.height = `${g.h}px`;
    img.style.transform = `translate3d(${v.x}px, ${v.y}px, 0)`;
  }, [geometry]);

  const setDrift = useCallback((on) => {
    driftRef.current = on;
    setDrifting(on);
    onDrift?.(on);
  }, [onDrift]);

  // start centred
  const center = useCallback(() => {
    const g = geometry();
    if (!g) return;
    view.current = { ...view.current, x: g.minX / 2, y: g.minY / 2 };
    apply();
  }, [geometry, apply]);

  // slow drift from side to side until the user takes over
  useEffect(() => {
    if (!ready) return undefined;
    let raf;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const g = geometry();
      if (driftRef.current && !drag.current && g && g.minX < -4) {
        const v = view.current;
        v.x += v.dir * DRIFT_PX_PER_S * dt;
        if (v.x <= g.minX) { v.x = g.minX; v.dir = 1; }
        if (v.x >= 0) { v.x = 0; v.dir = -1; }
        apply();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready, geometry, apply]);

  useEffect(() => {
    const onResize = () => apply();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [apply]);

  const zoomBy = useCallback((factor, cx, cy) => {
    const g = geometry();
    if (!g) return false;
    const v = view.current;
    const next = Math.max(1, Math.min(MAX_ZOOM, v.zoom * factor));
    if (next === v.zoom) return false;
    const px = cx ?? g.bw / 2;
    const py = cy ?? g.bh / 2;
    const k = next / v.zoom;
    v.x = px - (px - v.x) * k;
    v.y = py - (py - v.y) * k;
    v.zoom = next;
    apply();
    return true;
  }, [geometry, apply]);

  const onPointerDown = (e) => {
    setDrift(false);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: view.current.x, vy: view.current.y };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    view.current.x = d.vx + (e.clientX - d.x);
    view.current.y = d.vy + (e.clientY - d.y);
    apply();
  };
  const onPointerUp = () => { drag.current = null; };
  const onWheel = (e) => {
    setDrift(false);
    const r = boxRef.current.getBoundingClientRect();
    zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
  };

  useImperativeHandle(ref, () => ({
    /* answer the voice guide; a flat photo can only pan as far as it goes */
    turn(action, degrees = 45) {
      const g = geometry();
      if (!g) return { unavailable: 'The photo is still loading.' };
      const v = view.current;
      const step = (Math.max(10, Math.min(Number(degrees) || 45, 180)) / 90) * g.bw * 0.5;
      if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
        setDrift(false);
        const horizontal = action === 'left' || action === 'right';
        // a photo that exactly fits the screen has no room to pan: zoom in a little first, so "thoda left" works
        const room = horizontal ? -g.minX : -g.minY;
        let zoomed = false;
        if (room < step * 0.5 && v.zoom < MAX_ZOOM) zoomed = zoomBy(Math.min(MAX_ZOOM / v.zoom, 1.5));
        const before = { x: v.x, y: v.y };
        const s = zoomed ? (geometry()?.bw || g.bw) * 0.18 : step;
        if (action === 'left') v.x += s;
        if (action === 'right') v.x -= s;
        if (action === 'up') v.y += s * 0.6;
        if (action === 'down') v.y -= s * 0.6;
        apply();
        const moved = Math.abs(v.x - before.x) + Math.abs(v.y - before.y);
        if (moved < 2 && !zoomed) {
          return { at_edge: true, note: `This is a flat photo, not a 360°, so it only goes so far — already at its ${action} edge. Another view may show more.` };
        }
        return zoomed ? { zoomed_in_to_pan: true } : {};
      }
      if (action === 'zoom_in') return zoomBy(1.4) ? {} : { at_edge: true, note: 'Already zoomed in as far as the photo allows.' };
      if (action === 'zoom_out') return zoomBy(1 / 1.4) ? {} : { at_edge: true, note: 'Already showing the whole photo.' };
      if (action === 'reset') { view.current.zoom = 1; center(); return {}; }
      if (action === 'pause') { setDrift(false); return {}; }
      if (action === 'resume') { setDrift(true); return {}; }
      return { unavailable: `I can't do "${action}" with a photo.` };
    },
    zoom: (d) => zoomBy(d > 0 ? 1 / 1.2 : 1.2),
    toggleDrift: () => { setDrift(!driftRef.current); return !driftRef.current; },
  }), [geometry, apply, zoomBy, center, setDrift]);

  return (
    <div ref={boxRef} className="absolute inset-0 cursor-grab touch-none overflow-hidden active:cursor-grabbing"
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onWheel={onWheel}>
      {preview && !ready && (
        <img src={preview} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl opacity-60" />
      )}
      <img
        ref={imgRef}
        src={url}
        alt=""
        draggable={false}
        onLoad={() => { setReady(true); view.current.zoom = 1; center(); onLoad?.(); setDrift(drifting); }}
        onError={() => { if (url !== src) setUrl(src); else onError?.(); }}
        className={`absolute left-0 top-0 max-w-none select-none transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`}
        style={{ willChange: 'transform' }}
      />
    </div>
  );
});

export default FlatPhoto;
