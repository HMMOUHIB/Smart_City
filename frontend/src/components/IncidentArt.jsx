// Incident illustration: two soft organic blobs (shape seeded by the incident id, so every card
// gets its own) behind a hand-drawn duotone pictogram of the category. Pure SVG, no assets.
import { memo, useMemo } from 'react';
import { cn } from '../lib/cn.js';
import { toneOf } from '../lib/categoryTone.js';

// ---------------------------------------------------------------- seeded blob
function hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n) => n.toFixed(1);
/** Smooth closed blob through n jittered points (Catmull-Rom converted to cubic Béziers). */
function blobPath(seed, { n = 8, r = 36, jitter = 0.2, cx = 50, cy = 50 } = {}) {
  const rand = rng(seed);
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const rr = r * (1 - jitter + rand() * jitter * 2);
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  });
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n]; const p1 = pts[i]; const p2 = pts[(i + 1) % n]; const p3 = pts[(i + 2) % n];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${d}Z`;
}

// ---------------------------------------------------------------- pictograms (64 x 64)
// L = light fill (paper), S = soft fill (tinted), strokes use the tone ink.
const L = 'rgb(255 255 255 / 0.78)';
const PICTO = {
  WATER_LEAK: (S) => (
    <>
      <rect x="6" y="19" width="52" height="12" rx="3" fill={L} />
      <rect x="13" y="15" width="6" height="20" rx="2" fill={L} />
      <rect x="45" y="15" width="6" height="20" rx="2" fill={L} />
      <path d="M29 19l3.5 4.5-3 3 3.5 4.5" fill="none" />
      <path d="M36.5 24.5c2.5-1.5 5-1.6 7.5-.4" fill="none" />
      <path d="M32 35.5s-4.2 5-4.2 7.8a4.2 4.2 0 0 0 8.4 0c0-2.8-4.2-7.8-4.2-7.8z" fill={S} />
      <path d="M22.5 44s-3 3.6-3 5.6a3 3 0 0 0 6 0c0-2-3-5.6-3-5.6z" fill={S} />
      <path d="M41 46s-2.6 3.2-2.6 4.9a2.6 2.6 0 0 0 5.2 0c0-1.7-2.6-4.9-2.6-4.9z" fill={S} />
      <path d="M13 58.5c7-2.6 31-2.6 38 0" fill="none" />
    </>
  ),
  TRAFFIC: (S) => (
    <>
      <path d="M22 13h-5l5 6M42 13h5l-5 6M22 25h-5l5 6M42 25h5l-5 6" fill={L} />
      <rect x="22" y="5" width="20" height="41" rx="7" fill={L} />
      <circle cx="32" cy="14.5" r="4.2" fill={S} />
      <circle cx="32" cy="25.5" r="4.2" fill="none" />
      <circle cx="32" cy="36.5" r="4.2" fill="none" />
      <path d="M32 46v12M23 58.5h18" fill="none" />
      <path d="M49 6.5l3.5-3.5M50.5 12h4.5M47.5 2l.5-1" fill="none" />
    </>
  ),
  ROAD: (S) => (
    <>
      <path d="M25 6h14l15 52.5H10z" fill={L} />
      <path d="M32 10v5M32 21v6M32 34v7" fill="none" />
      <ellipse cx="41" cy="47" rx="8.5" ry="4.2" fill={S} />
      <path d="M34.5 45.5l-4-3.5M47.5 44.5l4-4M41 51.5l1 5" fill="none" />
      <path d="M13.5 43l4.5-13 4.5 13z" fill={L} />
      <path d="M11 43.5h14M15.6 37.5h5" fill="none" />
    </>
  ),
  INFRASTRUCTURE: (S) => (
    <>
      <path d="M7 11h50l-4.5 6.5h-41z" fill={L} />
      <path d="M13.5 17.5v41M50.5 17.5v41" fill="none" />
      <rect x="18" y="21.5" width="28" height="22" rx="2.5" fill={S} />
      <path d="M33 31l-6-5M33 31l7-3.5M33 31l-2 8M33 31l7.5 5.5M33 31l-9 3.5" fill="none" />
      <path d="M18 50h28M22 50v8.5M42 50v8.5" fill="none" />
      <path d="M6 58.5h52" fill="none" />
    </>
  ),
  WASTE: (S) => (
    <>
      <path d="M19 21.5c-.5-6 4.5-10 9.5-9 2-4.5 9.5-4.5 11.5.5 4.5 0 7 4 5.5 8.5" fill={S} />
      <rect x="12.5" y="21" width="39" height="5.5" rx="2.5" fill={L} />
      <path d="M17 26.5h30l-3 32H20z" fill={L} />
      <path d="M26 33v19M32 33v19M38 33v19" fill="none" />
      <path d="M52.5 40.5l4.5 2-1.5 4.5-4.5-1.5z" fill={S} />
      <rect x="4.5" y="50" width="10" height="5" rx="2" transform="rotate(-18 9.5 52.5)" fill={L} />
      <path d="M8 9.5c1.2-1.2 2.4-1.2 3.6 0M50 6c1.2-1.2 2.4-1.2 3.6 0" fill="none" />
    </>
  ),
  STREETLIGHT: (S) => (
    <>
      <path d="M22 58V22c0-8 6-13.5 14-13.5h6" fill="none" />
      <path d="M39.5 5.5h15L51 13H43z" fill={L} />
      <path d="M44 17.5l-2.5 4.5M50.5 17.5l2.5 4.5M47.2 17.5v5.5" fill="none" strokeDasharray="2.2 2.6" />
      <path d="M56.5 24l-3.5 4.5h4.5l-3.5 4.5" fill="none" />
      <path d="M15.5 58.5h13M17.5 58.5v-5.5h9v5.5" fill={S} />
    </>
  ),
  OTHER: (S) => (
    <>
      <path d="M32 58s-17-15.5-17-29a17 17 0 0 1 34 0c0 13.5-17 29-17 29z" fill={L} />
      <circle cx="32" cy="29" r="9" fill={S} />
      <path d="M29 26.5a3.2 3.2 0 1 1 4.4 3c-1 .4-1.4 1.1-1.4 2.2M32 35.5v.1" fill="none" />
    </>
  ),
};

/**
 * @param code  category code (WATER_LEAK, ROAD...)
 * @param seed  anything stable (incident id): drives the blob shapes
 * @param size  rendered size in px (square)
 */
export const IncidentArt = memo(function IncidentArt({ code, seed = code, size = 120, className }) {
  const t = toneOf(code);
  const draw = PICTO[code] || PICTO.OTHER;
  const [a, b] = useMemo(() => {
    const h = hash(`${seed}`);
    return [
      blobPath(h, { n: 8, r: 38, jitter: 0.18, cx: 47, cy: 53 }),
      blobPath(h ^ 0x9e3779b9, { n: 7, r: 31, jitter: 0.24, cx: 55, cy: 45 }),
    ];
  }, [seed]);
  // Stroke in px on screen, whatever the size: convert to the pictogram's user units.
  const px = size >= 110 ? 2.1 : size >= 64 ? 1.8 : 1.5;
  const sw = px / (size * 0.00875);
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={cn('incident-art shrink-0 overflow-visible', className)} aria-hidden="true" focusable="false">
      <path className="art-blob art-blob-a" d={a} fill={t.a} fillOpacity="0.9" />
      <path className="art-blob art-blob-b" d={b} fill={t.b} fillOpacity="0.55" />
      <g transform="translate(22 22) scale(0.875)" stroke={t.c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
        <g className="art-picto">{draw(`color-mix(in srgb, ${t.c} 26%, white)`)}</g>
      </g>
    </svg>
  );
});
