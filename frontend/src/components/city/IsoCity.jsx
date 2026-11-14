// "Live city": a hand-built isometric Grand Tunis (pure SVG, no 3D engine, no download) with the
// incidents standing on it as pins. Porcelain buildings with blue window bands, glass towers, the
// lake on the east side, parks, and data flowing along the two avenues.
// Pins: position from lat/lng (north up-left, east down-right), colour = priority, HIGH pulses.
// It behaves like a map: drag to pan, wheel / pinch / buttons to zoom, click a pin to fly to it.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { CATEGORY_GLYPH } from '../categoryGlyphs.js';
import { IconUnknown } from '../icons.jsx';
import { PRIORITY, STATUS } from '../../lib/constants.js';
import { cn } from '../../lib/cn.js';
import { tr } from '../../i18n/index.js';

const N = 12; // tiles per side
const TW = 64; const TH = 32; // tile footprint on screen
const MAXH = 150; // tallest tower
const DEPTH = 26; // platform thickness
const ROADS = [4, 8];

const P = (i, j) => [(i - j) * (TW / 2), (i + j) * (TH / 2)]; // tile corner -> screen
const pts = (arr) => arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
const prio = (level) => `var(${PRIORITY[level]?.token || '--color-fg-subtle'})`;
const OPEN = (i) => !['RESOLVED', 'CLOSED', 'MERGED'].includes(i.status);

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** Deterministic city: same seed, same skyline (no layout shift between renders). */
function buildCity(seed) {
  const r = rng(seed);
  const tiles = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const road = ROADS.includes(i) || ROADS.includes(j);
      const water = i >= 10 && j >= 1 && j <= 9;
      const park = (i >= 5 && i <= 6 && j <= 1) || (i >= 1 && i <= 2 && j >= 9 && j <= 10);
      let kind = 'empty'; let h = 0; let s = 0.78;
      if (water) kind = 'water';
      else if (road) kind = 'road';
      else if (park) kind = 'park';
      else {
        const d = Math.hypot(i - 6, j - 6); // downtown around (6,6)
        const tall = Math.max(0, 1 - d / 7.5);
        const roll = r();
        if (roll < 0.1) kind = 'plaza';
        else if (roll < 0.22 + tall * 0.2) { kind = 'glass'; h = 40 + tall * 90 + r() * 30; s = 0.62 + r() * 0.12; }
        else if (roll < 0.3) { kind = 'accent'; h = 26 + tall * 60 + r() * 20; s = 0.7; }
        else if (roll < 0.62) { kind = 'tower'; h = 30 + tall * 110 + r() * 26; s = 0.6 + r() * 0.16; }
        else { kind = 'block'; h = 12 + r() * 16 + tall * 10; s = 0.82 + r() * 0.08; }
        h = Math.min(MAXH, h);
      }
      tiles.push({ i, j, kind, h: Math.round(h), s, roof: r(), delay: Math.round((i + j) * 38 + r() * 120) });
    }
  }
  return tiles;
}

/** Prism (box) on a tile: footprint scale s, height h. Returns the corner points. */
function prism(i, j, s, h) {
  const [cx, cy0] = P(i + 0.5, j + 0.5);
  const cy = cy0;
  const hw = (TW / 2) * s; const hh = (TH / 2) * s;
  const T = [cx, cy - hh]; const R = [cx + hw, cy]; const B = [cx, cy + hh]; const L = [cx - hw, cy];
  const up = (p) => [p[0], p[1] - h];
  return { T, R, B, L, Tu: up(T), Ru: up(R), Bu: up(B), Lu: up(L), cx, cy };
}

/** One path with every window band on a face (left: L->B edge, right: B->R edge). */
function bands(a, b, h, step = 9, band = 4, from = 7) {
  let d = '';
  const ins = 3; // inset along the edge
  const dx = b[0] - a[0]; const dy = b[1] - a[1]; const len = Math.hypot(dx, dy);
  const ux = (dx / len) * ins; const uy = (dy / len) * ins;
  for (let y = from; y + band < h - 4; y += step) {
    const p1 = [a[0] + ux, a[1] + uy - y]; const p2 = [b[0] - ux, b[1] - uy - y];
    d += `M${p1[0].toFixed(1)},${p1[1].toFixed(1)}L${p2[0].toFixed(1)},${p2[1].toFixed(1)}L${p2[0].toFixed(1)},${(p2[1] - band).toFixed(1)}L${p1[0].toFixed(1)},${(p1[1] - band).toFixed(1)}Z`;
  }
  return d;
}

const SKIN = {
  tower: { top: '#ffffff', left: '#f1f3fb', right: '#dfe4f5', winL: '#b4cdf8', winR: '#8fb3f3', edge: '#d3d9ee' },
  block: { top: '#ffffff', left: '#eef1fa', right: '#dce2f3', winL: '#c9d9f8', winR: '#a9c3f2', edge: '#d3d9ee' },
  accent: { top: '#8576f8', left: '#efedff', right: '#dcd8fb', winL: '#b9b0fb', winR: '#9a8ef6', edge: '#cfc9f5' },
  glass: { top: 'rgb(205 222 255 / 0.92)', left: 'rgb(170 199 252 / 0.42)', right: 'rgb(132 172 245 / 0.5)', winL: 'rgb(255 255 255 / 0.55)', winR: 'rgb(255 255 255 / 0.35)', edge: '#8fb3f3' },
};

function Building({ t, uid }) {
  const k = SKIN[t.kind];
  const b = prism(t.i, t.j, t.s, t.h);
  const glass = t.kind === 'glass';
  return (
    <g className="iso-rise" style={{ animationDelay: `${t.delay}ms` }}>
      <polygon points={pts([b.L, b.B, b.Bu, b.Lu])} fill={k.left} stroke={k.edge} strokeWidth="0.6" />
      <polygon points={pts([b.B, b.R, b.Ru, b.Bu])} fill={k.right} stroke={k.edge} strokeWidth="0.6" />
      <path d={bands(b.L, b.B, t.h, glass ? 7 : 9, glass ? 1.2 : 4)} fill={k.winL} />
      <path d={bands(b.B, b.R, t.h, glass ? 7 : 9, glass ? 1.2 : 4)} fill={k.winR} />
      <polygon points={pts([b.Tu, b.Ru, b.Bu, b.Lu])} fill={k.top} stroke={k.edge} strokeWidth="0.6" />
      {glass ? <polyline points={pts([b.Lu, b.Bu, b.Ru])} fill="none" stroke="#fff" strokeWidth="1" opacity="0.9" /> : null}
      {/* roof details: helipad on the tallest, small plant rooms elsewhere, a lit antenna now and then */}
      {t.h > 120 ? (
        <g>
          <ellipse cx={b.cx} cy={b.cy - t.h} rx={TW * t.s * 0.26} ry={TH * t.s * 0.26} fill="none" stroke="#9fb9f2" strokeWidth="1.2" />
          <line x1={b.cx} y1={b.cy - t.h} x2={b.cx} y2={b.cy - t.h - 26} stroke="#7d6ff6" strokeWidth="1.6" />
          <circle cx={b.cx} cy={b.cy - t.h - 27} r="2.6" fill={`url(#${uid}-tip)`} className="iso-blink" />
        </g>
      ) : t.kind !== 'glass' && t.roof > 0.45 ? (() => {
        const m = prism(t.i, t.j, t.s * 0.38, 7);
        const lift = (p) => [p[0], p[1] - t.h];
        return (
          <g>
            <polygon points={pts([m.L, m.B, m.Bu, m.Lu].map(lift))} fill="#eef1fa" stroke="#d3d9ee" strokeWidth="0.5" />
            <polygon points={pts([m.B, m.R, m.Ru, m.Bu].map(lift))} fill="#dbe1f3" stroke="#d3d9ee" strokeWidth="0.5" />
            <polygon points={pts([m.Tu, m.Ru, m.Bu, m.Lu].map(lift))} fill="#fff" stroke="#d3d9ee" strokeWidth="0.5" />
          </g>
        );
      })() : null}
    </g>
  );
}

function Trees({ i, j }) {
  const spots = [[0.32, 0.36], [0.68, 0.4], [0.45, 0.72], [0.78, 0.76]];
  return (
    <g>
      {spots.map(([a, b], n) => {
        const [x, y] = P(i + a, j + b);
        return (
          <g key={n} className="iso-rise" style={{ animationDelay: `${(i + j) * 38 + n * 40}ms` }}>
            <ellipse cx={x + 3} cy={y + 1} rx="7" ry="3" fill="rgb(40 90 70 / 0.12)" />
            <line x1={x} y1={y} x2={x} y2={y - 6} stroke="#9b8f7c" strokeWidth="1.6" />
            <circle cx={x} cy={y - 12} r="7.5" fill="#8fd2ac" />
            <circle cx={x - 2.4} cy={y - 14.5} r="3.4" fill="#b6e6c9" />
          </g>
        );
      })}
    </g>
  );
}

function Ground({ t }) {
  const poly = pts([P(t.i, t.j), P(t.i + 1, t.j), P(t.i + 1, t.j + 1), P(t.i, t.j + 1)]);
  if (t.kind === 'water') return <polygon points={poly} fill="#d4e2fd" stroke="#c5d6fb" strokeWidth="0.5" />;
  if (t.kind === 'road') return <polygon points={poly} fill="#ffffff" stroke="#e9ecf7" strokeWidth="0.5" />;
  if (t.kind === 'park') return <polygon points={poly} fill="#e0f2e7" stroke="#cfe9d9" strokeWidth="0.5" />;
  if (t.kind === 'plaza') return <polygon points={poly} fill="#f8f8fe" stroke="#e3e6f4" strokeWidth="0.5" />;
  return <polygon points={poly} fill="#eef1fa" stroke="#e1e5f3" strokeWidth="0.5" />;
}

/** Map incidents to continuous tile coordinates. Bounding box from the data (padded), or Grand Tunis. */
function project(points) {
  const lats = points.map((p) => p.lat); const lngs = points.map((p) => p.lng);
  let box = { minLat: 36.76, maxLat: 36.92, minLng: 10.08, maxLng: 10.32 };
  if (points.length >= 3) {
    // 8th-92nd percentile, so one far-away report does not squeeze the others into the centre
    const q = (arr, f) => { const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.max(0, Math.round(f * (a.length - 1))))]; };
    const pad = (a, b) => Math.max((b - a) * 0.08, 0.004);
    const minLat = q(lats, 0.08); const maxLat = q(lats, 0.92); const minLng = q(lngs, 0.08); const maxLng = q(lngs, 0.92);
    box = { minLat: minLat - pad(minLat, maxLat), maxLat: maxLat + pad(minLat, maxLat), minLng: minLng - pad(minLng, maxLng), maxLng: maxLng + pad(minLng, maxLng) };
  }
  return (p) => {
    const u = Math.min(1, Math.max(0, (p.lng - box.minLng) / (box.maxLng - box.minLng)));
    const v = Math.min(1, Math.max(0, (box.maxLat - p.lat) / (box.maxLat - box.minLat)));
    return [0.5 + u * (N - 1), 0.5 + v * (N - 1)];
  };
}

function Pin({ x, y, top, item, selected, hovered, zoom, onPick, onHover }) {
  const Glyph = CATEGORY_GLYPH[item.categoryCode] || IconUnknown;
  const color = prio(item.priorityLevel);
  const pulse = item.priorityLevel === 'HIGH' && OPEN(item);
  const label = [item.categoryLabel, item.zone, STATUS[item.status]?.label, tr('priorité {p}', { p: PRIORITY[item.priorityLevel]?.label?.toLowerCase() || '—' })].filter(Boolean).join(' · ');
  const s = 0.86 / zoom ** 0.55; // pins grow a little when zooming in, not as much as the city
  return (
    <g
      className={cn('iso-pin', (selected || hovered) && 'iso-pin--on')}
      role="button"
      tabIndex={0}
      aria-label={tr('{label}. Entrée pour zoomer dessus.', { label })}
      data-pin=""
      onClick={() => onPick(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(item); } }}
      onMouseEnter={() => onHover(item)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(item)}
      onBlur={() => onHover(null)}
    >
      <ellipse cx={x} cy={y} rx={7 * s} ry={3.5 * s} fill={color} opacity="0.28" />
      <circle cx={x} cy={y} r={2.2 * Math.max(s, 0.5)} fill={color} />
      <line x1={x} y1={y} x2={x} y2={top} stroke={color} strokeWidth={1.4 / zoom ** 0.5} strokeDasharray="2 3" opacity="0.75" />
      <g transform={`translate(${x.toFixed(1)} ${top.toFixed(1)}) scale(${s.toFixed(3)})`}><g className="iso-pin__head">
        {pulse ? <circle cx="0" cy="-20" r="12" fill={color} className="iso-pin__pulse" /> : null}
        <path d="M0 0C-4-6-12-10-12-20A12 12 0 1 1 12-20C12-10 4-6 0 0Z" fill={selected ? color : '#fff'} stroke={color} strokeWidth="2" className="iso-pin__ring" style={{ filter: 'drop-shadow(0 6px 8px rgb(40 40 120 / 0.22))' }} />
        <Glyph x={-8} y={-28} size={16} strokeWidth={1.9} style={{ color: selected ? '#fff' : color }} />
      </g></g>
    </g>
  );
}

const MIN_K = 1; const MAX_K = 5; const FOCUS_K = 2.8;
const clampK = (k) => Math.min(MAX_K, Math.max(MIN_K, k));

/**
 * <IsoCity incidents onSelect selectedId seed className label />
 * incidents: [{ id?, lat, lng, priorityLevel, status?, categoryCode?, categoryLabel?, zone? }]
 * Interactive like a map: drag to pan, wheel / pinch / +- buttons to zoom, click a pin to fly to it.
 * onSelect: adds an "Ouvrir la fiche" button on the focused pin's card.
 */
export function IsoCity({ incidents = [], onSelect, selectedId, seed = 7, className, label, maxPins = 48, float = true, interactive = true }) {
  const uid = useId().replace(/:/g, '');
  const svgRef = useRef(null);
  const [hover, setHover] = useState(null);
  const [focus, setFocus] = useState(null);
  const [cam, setCam] = useState({ k: 1, x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const camRef = useRef(cam);
  useEffect(() => { camRef.current = cam; }, [cam]);
  const anim = useRef(0);
  const tiles = useMemo(() => buildCity(seed), [seed]);
  const heightAt = useMemo(() => {
    const m = new Map(tiles.map((t) => [`${t.i},${t.j}`, ['tower', 'block', 'glass', 'accent'].includes(t.kind) ? t.h : 0]));
    return (i, j) => m.get(`${Math.floor(i)},${Math.floor(j)}`) || 0;
  }, [tiles]);

  const pins = useMemo(() => {
    const pts0 = incidents.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    const ranked = [...pts0].sort((a, b) => (PRIORITY[b.priorityLevel]?.rank || 0) - (PRIORITY[a.priorityLevel]?.rank || 0)).slice(0, maxPins);
    const proj = project(pts0);
    return ranked.map((p, n) => {
      const [i, j] = proj(p);
      const [x, y] = P(i, j);
      return { key: p.id || `${p.lat},${p.lng},${n}`, item: p, x, y, top: y - heightAt(i, j) - 18 - (n % 3) * 6 };
    }).sort((a, b) => a.y - b.y);
  }, [incidents, maxPins, heightAt]);

  // viewBox: whole platform + tallest tower + pin heads
  const minX = -N * (TW / 2) - 12; const width = N * TW + 24;
  const skyline = Math.min(...tiles.map((t) => P(t.i + 0.5, t.j + 0.5)[1] - t.h - (t.h > 120 ? 34 : 6)), ...pins.map((p) => p.top - 36));
  const minY = Math.floor(skyline - 8); const height = N * TH + DEPTH + 40 - minY;

  // ---- camera: keep the city covering the frame, animate with rAF (instant with reduced motion)
  const bound = useCallback(({ k, x, y }) => {
    const kk = clampK(k);
    const cx = (v) => Math.min(minX - minX * kk, Math.max(minX + width - (minX + width) * kk, v));
    const cy = (v) => Math.min(minY - minY * kk, Math.max(minY + height - (minY + height) * kk, v));
    return { k: kk, x: cx(x), y: cy(y) };
  }, [minX, minY, width, height]);
  const flyTo = useCallback((target) => {
    cancelAnimationFrame(anim.current);
    const to = bound(target);
    const from = camRef.current;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setCam(to); return; }
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 650); const e = 1 - (1 - t) ** 3;
      setCam({ k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
      if (t < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, [bound]);
  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  const toSvg = (clientX, clientY) => {
    const svg = svgRef.current; const ctm = svg?.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint(); pt.x = clientX; pt.y = clientY;
    const r = pt.matrixTransform(ctm.inverse());
    return { x: r.x, y: r.y };
  };
  const zoomAt = useCallback((px, py, factor) => {
    const c = camRef.current; const k = clampK(c.k * factor);
    setCam(bound({ k, x: px - (px - c.x) * (k / c.k), y: py - (py - c.y) * (k / c.k) }));
  }, [bound]);
  const center = { x: minX + width / 2, y: minY + height / 2 };
  const zoomBy = (factor) => { const c = camRef.current; const k = clampK(c.k * factor); flyTo({ k, x: center.x - (center.x - c.x) * (k / c.k), y: center.y - (center.y - c.y) * (k / c.k) }); };
  const reset = () => { setFocus(null); flyTo({ k: 1, x: 0, y: 0 }); };
  const pick = (item) => {
    const p = pins.find((q) => q.item === item);
    if (!p) return;
    setFocus(item);
    const k = Math.max(FOCUS_K, camRef.current.k);
    const fy = (p.y + p.top) / 2; // between the pin's foot and its head
    flyTo({ k, x: center.x - p.x * k, y: center.y - fy * k });
  };

  // wheel zoom (non-passive so the page does not scroll while zooming the city)
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !interactive) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      cancelAnimationFrame(anim.current);
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const r = pt.matrixTransform(svg.getScreenCTM().inverse());
      zoomAt(r.x, r.y, Math.exp(-e.deltaY * 0.0018));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [interactive, zoomAt]);

  // drag to pan, two fingers to pinch-zoom
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const moved = useRef(false);
  const onPointerDown = (e) => {
    if (!interactive) return;
    cancelAnimationFrame(anim.current);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = false;
    if (pointers.current.size === 1) gesture.current = { type: 'pan', sx: e.clientX, sy: e.clientY, cam: camRef.current };
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const mid = toSvg((a.x + b.x) / 2, (a.y + b.y) / 2);
      gesture.current = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), mid, cam: camRef.current };
    }
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current; if (!g) return;
    if (g.type === 'pan') {
      const dx = e.clientX - g.sx; const dy = e.clientY - g.sy;
      if (!moved.current && Math.hypot(dx, dy) < 5) return;
      if (!moved.current) { moved.current = true; setDragging(true); svgRef.current?.setPointerCapture?.(e.pointerId); }
      const scale = width / (svgRef.current?.getBoundingClientRect().width || width);
      setCam(bound({ k: g.cam.k, x: g.cam.x + dx * scale, y: g.cam.y + dy * scale }));
    } else if (g.type === 'pinch' && pointers.current.size === 2) {
      moved.current = true;
      const [a, b] = [...pointers.current.values()];
      const k = clampK(g.cam.k * (Math.hypot(a.x - b.x, a.y - b.y) / g.d));
      setCam(bound({ k, x: g.mid.x - (g.mid.x - g.cam.x) * (k / g.cam.k), y: g.mid.y - (g.mid.y - g.cam.y) * (k / g.cam.k) }));
    }
  };
  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) { gesture.current = null; setDragging(false); }
  };
  // a drag must not end with a click on a pin
  const onClickCapture = (e) => { if (moved.current) { e.stopPropagation(); e.preventDefault(); moved.current = false; } };
  const onKeyDown = (e) => {
    if (e.target !== svgRef.current) return;
    const step = 40;
    const map = { '+': () => zoomBy(1.4), '=': () => zoomBy(1.4), '-': () => zoomBy(1 / 1.4), '0': reset,
      ArrowLeft: () => setCam((c) => bound({ ...c, x: c.x + step })), ArrowRight: () => setCam((c) => bound({ ...c, x: c.x - step })),
      ArrowUp: () => setCam((c) => bound({ ...c, y: c.y + step })), ArrowDown: () => setCam((c) => bound({ ...c, y: c.y - step })) };
    if (map[e.key]) { e.preventDefault(); map[e.key](); }
  };

  const objects = tiles.filter((t) => t.kind !== 'empty').sort((a, b) => (a.i + a.j) - (b.i + b.j) || a.i - b.i);
  const flows = [
    [P(0, 4.5), P(N, 4.5)],
    [P(8.5, 0), P(8.5, N)],
    [P(0, 8.5), P(10, 8.5)],
  ];
  const shown = focus || hover || pins.find((p) => p.item.id && p.item.id === selectedId)?.item || null;
  const shownPin = shown ? pins.find((p) => p.item === shown) : null;
  const sx = (v) => ((v * cam.k + cam.x - minX) / width) * 100; // svg x -> % of the frame
  const sy = (v) => ((v * cam.k + cam.y - minY) / height) * 100;
  const pinTop = shownPin ? shownPin.top - 40 * (0.86 / cam.k ** 0.55) / 0.86 : 0;
  const zoomed = cam.k > 1.02;
  const below = shownPin ? sy(pinTop) < 24 : false; // no room above the pin: show the card under it

  return (
    <div className={cn('iso-city relative select-none', className)}>
      <svg
        ref={svgRef}
        viewBox={`${minX} ${minY} ${width} ${height}`}
        className={cn('block h-auto w-full rounded-[20px] outline-none focus-visible:ring-2 focus-visible:ring-accent/60', zoomed ? 'overflow-hidden' : 'overflow-visible', interactive && (dragging ? 'cursor-grabbing' : 'cursor-grab'))}
        style={{ touchAction: interactive && zoomed ? 'none' : 'pan-y' }}
        role="group"
        aria-label={`${label || tr('Vue 3D du Grand Tunis avec les incidents')}. ${tr('Glisser pour déplacer, molette ou + / − pour zoomer, flèches pour se déplacer.')}`}
        tabIndex={interactive ? 0 : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={onClickCapture}
        onKeyDown={onKeyDown}
        onDoubleClick={(e) => { if (!interactive || e.target.closest?.('[data-pin]')) return; const p = toSvg(e.clientX, e.clientY); cancelAnimationFrame(anim.current); zoomAt(p.x, p.y, 1.8); }}
      >
        <defs>
          <linearGradient id={`${uid}-side-l`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e3e7f6" /><stop offset="1" stopColor="#cfd5ee" /></linearGradient>
          <linearGradient id={`${uid}-side-r`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d2d8ef" /><stop offset="1" stopColor="#bcc4e6" /></linearGradient>
          <radialGradient id={`${uid}-tip`}><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#7d6ff6" /></radialGradient>
          <filter id={`${uid}-glow`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4" /></filter>
          <filter id={`${uid}-shadow`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="18" /></filter>
        </defs>
        <g transform={`translate(${cam.x.toFixed(2)} ${cam.y.toFixed(2)}) scale(${cam.k.toFixed(4)})`}>
        <g className={float && !zoomed ? 'iso-city__float' : undefined}>
          {/* soft shadow under the plinth */}
          <ellipse cx="0" cy={N * TH + DEPTH + 10} rx={N * TW * 0.42} ry="26" fill="rgb(60 50 160 / 0.18)" filter={`url(#${uid}-shadow)`} />
          {/* plinth */}
          <polygon points={pts([P(0, N), P(N, N), [P(N, N)[0], P(N, N)[1] + DEPTH], [P(0, N)[0], P(0, N)[1] + DEPTH]])} fill={`url(#${uid}-side-l)`} />
          <polygon points={pts([P(N, N), P(N, 0), [P(N, 0)[0], P(N, 0)[1] + DEPTH], [P(N, N)[0], P(N, N)[1] + DEPTH]])} fill={`url(#${uid}-side-r)`} />
          <polyline points={pts([P(0, N), P(N, N), P(N, 0)])} fill="none" stroke="#fff" strokeWidth="1.5" />
          {/* ground */}
          {tiles.map((t) => <Ground key={`g${t.i}-${t.j}`} t={t} />)}
          {/* avenue markings and data flowing along them */}
          {ROADS.map((k) => (
            <g key={k} stroke="#cfd6ee" strokeWidth="1" strokeDasharray="6 7" fill="none">
              <line x1={P(0, k + 0.5)[0]} y1={P(0, k + 0.5)[1]} x2={P(N, k + 0.5)[0]} y2={P(N, k + 0.5)[1]} />
              <line x1={P(k + 0.5, 0)[0]} y1={P(k + 0.5, 0)[1]} x2={P(k + 0.5, N)[0]} y2={P(k + 0.5, N)[1]} />
            </g>
          ))}
          {flows.map(([a, b], n) => (
            <g key={n}>
              <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#7d6ff6" strokeWidth="5" opacity="0.28" filter={`url(#${uid}-glow)`} />
              <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#6d5ff8" strokeWidth="2" strokeLinecap="round" className="iso-flow" style={{ animationDelay: `${n * -0.8}s` }} />
            </g>
          ))}
          {/* lake ripples */}
          {[2.5, 4.6, 6.8].map((j) => <path key={j} d={`M${P(10.3, j)[0]},${P(10.3, j)[1]} q 10 -4 20 0 t 20 0`} fill="none" stroke="#fff" strokeWidth="1.2" opacity="0.8" />)}
          {/* buildings and trees, back to front */}
          {objects.map((t) => (t.kind === 'park' ? <Trees key={`o${t.i}-${t.j}`} i={t.i} j={t.j} /> : SKIN[t.kind] ? <Building key={`o${t.i}-${t.j}`} t={t} uid={uid} /> : null))}
          {/* incidents */}
          {pins.map((p) => (
            <Pin key={p.key} x={p.x} y={p.y} top={p.top} item={p.item} zoom={cam.k} selected={(Boolean(selectedId) && p.item.id === selectedId) || focus === p.item} hovered={hover === p.item} onPick={pick} onHover={setHover} />
          ))}
        </g>
        </g>
      </svg>

      {shown && shownPin ? (
        <div
          className={cn('absolute z-10 w-max max-w-60 -translate-x-1/2 rounded-2xl border border-white/80 bg-white/95 px-3 py-2 text-xs shadow-pop backdrop-blur', below ? 'translate-y-2' : '-translate-y-full', focus === shown && onSelect ? 'pointer-events-auto' : 'pointer-events-none')}
          style={{ left: `${Math.min(90, Math.max(10, sx(shownPin.x)))}%`, top: below ? `${Math.min(92, sy(shownPin.y))}%` : `calc(${sy(pinTop)}% - 6px)` }}
          role="status"
        >
          {shown.categoryLabel ? <p className="font-semibold text-fg">{shown.categoryLabel}</p> : null}
          <p className="flex items-center gap-1.5 text-fg-muted">
            <span className="size-2 rounded-full" style={{ background: prio(shown.priorityLevel) }} aria-hidden="true" />
            {tr('Priorité {p}', { p: PRIORITY[shown.priorityLevel]?.label?.toLowerCase() || '—' })}{shown.zone ? ` · ${shown.zone}` : ''}
          </p>
          {shown.status ? <p className="text-fg-subtle">{STATUS[shown.status]?.label}{shown.reportCount ? ` · ${tr('{n} signalement(s)', { n: shown.reportCount })}` : ''}</p> : null}
          {focus === shown && onSelect ? (
            <button type="button" className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[linear-gradient(180deg,#6d5ff8,#5242ef)] px-2.5 py-1 font-semibold text-white" onClick={() => onSelect(shown)}>
              {tr('Ouvrir la fiche')} <span aria-hidden="true">→</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {interactive ? (
        <div className="absolute bottom-2 right-2 z-10 flex items-center gap-1 rounded-full border border-white bg-white/90 p-1 shadow-[var(--shadow-glass)] backdrop-blur">
          <button type="button" className="grid size-8 place-items-center rounded-full text-fg-muted hover:bg-accent-soft hover:text-accent disabled:opacity-40" onClick={() => zoomBy(1 / 1.5)} disabled={!zoomed} aria-label={tr('Dézoomer')}><Minus className="size-4" aria-hidden="true" /></button>
          <span className="w-10 text-center font-mono text-[11px] text-fg-subtle" aria-live="polite">{Math.round(cam.k * 100)}%</span>
          <button type="button" className="grid size-8 place-items-center rounded-full text-fg-muted hover:bg-accent-soft hover:text-accent disabled:opacity-40" onClick={() => zoomBy(1.5)} disabled={cam.k >= MAX_K - 0.01} aria-label={tr('Zoomer')}><Plus className="size-4" aria-hidden="true" /></button>
          <button type="button" className="grid size-8 place-items-center rounded-full text-fg-muted hover:bg-accent-soft hover:text-accent disabled:opacity-40" onClick={reset} disabled={!zoomed && !focus} aria-label={tr('Recentrer la vue')}><Maximize2 className="size-4" aria-hidden="true" /></button>
        </div>
      ) : null}
    </div>
  );
}

/** Legend chips for the pins (priority colours). */
export function IsoLegend({ counts = {}, className }) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-2 text-xs', className)}>
      {['HIGH', 'MEDIUM', 'LOW'].map((k) => (
        <li key={k} className="flex items-center gap-1.5 rounded-full border border-line bg-white/80 px-2.5 py-1 font-medium text-fg-muted">
          <span className="size-2 rounded-full" style={{ background: prio(k) }} aria-hidden="true" />
          {PRIORITY[k].label}{counts[k] !== undefined ? <span className="font-mono text-fg">{counts[k]}</span> : null}
        </li>
      ))}
    </ul>
  );
}
