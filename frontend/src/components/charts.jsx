// Small SVG charts (no chart library): thin marks, 2px gaps, recessive axes, hover tooltips,
// a legend with values, and a hidden data table for screen readers.
import { useMemo, useState } from 'react';
import { m as motion, useReducedMotion } from 'motion/react';
import { DURATION, EASE_OUT } from '../lib/motion.js';
import { shortDate } from '../lib/format.js';
import { tr } from '../i18n/index.js';

function SrTable({ caption, rows }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <tbody>{rows.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody>
    </table>
  );
}

/** Donut: share of a whole. items: [{ key, label, value, color }] */
export function Donut({ items, title, centerLabel }) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState(null);
  const total = items.reduce((s, i) => s + i.value, 0);
  const R = 70; const W = 18; const C = 2 * Math.PI * R; const GAP = 2;
  const arcs = useMemo(() => items.filter((i) => i.value > 0).reduce((out, i) => {
    const offset = out.length ? out[out.length - 1].end : 0;
    const len = (i.value / total) * C;
    return [...out, { ...i, offset, end: offset + len, len: Math.max(0, len - GAP) }];
  }, []), [items, total, C]);
  const shown = hover ? items.find((i) => i.key === hover) : null;
  return (
    <div className="flex flex-col items-center gap-5">
      <svg viewBox="0 0 180 180" className="size-44 shrink-0" role="img" aria-label={`${title} : ${items.map((i) => `${i.label} ${i.value}`).join(', ')}`}>
        <circle cx="90" cy="90" r={R} fill="none" stroke="var(--color-accent-soft)" strokeWidth={W} />
        {arcs.map((a, idx) => (
          <motion.circle
            key={a.key} cx="90" cy="90" r={R} fill="none" stroke={a.color} strokeWidth={hover === a.key ? W + 4 : W}
            strokeDasharray={`${a.len} ${C}`} strokeDashoffset={-a.offset} transform="rotate(-90 90 90)" strokeLinecap="butt"
            initial={{ strokeDasharray: `0 ${C}` }} animate={{ strokeDasharray: `${a.len} ${C}` }}
            transition={{ duration: reduce ? 0 : DURATION.slow, ease: EASE_OUT, delay: reduce ? 0 : idx * 0.05 }}
            onMouseEnter={() => setHover(a.key)} onMouseLeave={() => setHover(null)}
            style={{ cursor: 'default', transition: 'stroke-width 150ms ease-out' }}
          />
        ))}
        <text x="90" y="86" textAnchor="middle" className="fill-fg font-display text-[26px] font-semibold">{shown ? shown.value : total}</text>
        <text x="90" y="106" textAnchor="middle" className="fill-fg-subtle text-[10px]">{shown ? `${Math.round((shown.value / total) * 100)} %` : centerLabel || tr('incidents')}</text>
      </svg>
      <ul className="grid w-full gap-1.5 text-sm">
        {items.map((i) => (
          <li key={i.key} onMouseEnter={() => setHover(i.key)} onMouseLeave={() => setHover(null)}
            className={`flex items-center justify-between gap-3 rounded px-1.5 py-0.5 transition-colors duration-150 ${hover === i.key ? 'bg-panel-hover' : ''}`}>
            <span className="flex min-w-0 items-center gap-2 text-fg-muted"><span className="size-2.5 shrink-0 rounded-sm" style={{ background: i.color }} aria-hidden="true" /><span className="truncate">{i.label}</span></span>
            <span className="font-mono text-fg">{i.value}</span>
          </li>
        ))}
      </ul>
      <SrTable caption={title} rows={items.map((i) => [i.label, i.value])} />
    </div>
  );
}

/** Horizontal bars: magnitude by label. items: [{ key, label, value, color? }] */
export function BarList({ items, title, max: maxProp }) {
  const reduce = useReducedMotion();
  const max = maxProp || Math.max(1, ...items.map((i) => i.value));
  return (
    <div>
      <ul className="flex flex-col gap-2.5">
        {items.map((i, idx) => (
          <li key={i.key} className="grid grid-cols-[minmax(84px,1fr)_2fr_auto] items-center gap-3 text-sm" title={`${i.label} : ${i.value}`}>
            <span className="truncate text-fg-muted">{i.label}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-accent-soft">
              <motion.span className="block h-full rounded-full" style={{ background: i.color || 'var(--color-accent)' }}
                initial={{ width: 0 }} animate={{ width: `${(i.value / max) * 100}%` }}
                transition={{ duration: reduce ? 0 : DURATION.slow, ease: EASE_OUT, delay: reduce ? 0 : idx * 0.04 }} />
            </span>
            <span className="w-8 text-right font-mono text-fg">{i.value}</span>
          </li>
        ))}
      </ul>
      <SrTable caption={title} rows={items.map((i) => [i.label, i.value])} />
    </div>
  );
}

/** Trend line (single series) with crosshair + tooltip. points: [{ day, count }] */
export function TrendLine({ points, title }) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState(null);
  const W = 640; const H = 200; const P = { l: 28, r: 12, t: 12, b: 24 };
  const max = Math.max(1, ...points.map((p) => p.count));
  const x = (i) => P.l + (i / Math.max(1, points.length - 1)) * (W - P.l - P.r);
  const y = (v) => H - P.b - (v / max) * (H - P.t - P.b);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.count).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1)},${H - P.b} L${x(0)},${H - P.b} Z`;
  const ticks = [0, Math.round(max / 2), max];
  const labelEvery = Math.ceil(points.length / 7);
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const rel = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((rel - P.l) / (W - P.l - P.r)) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };
  const hp = hover !== null ? points[hover] : null;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-52 w-full" role="img" aria-label={tr('{title}. Maximum {max} par jour.', { title, max })}
        onMouseMove={onMove} onMouseLeave={() => setHover(null)} preserveAspectRatio="none">
        <defs>
          <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--color-accent)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--color-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <text x={P.l - 6} y={y(t) + 3} textAnchor="end" className="fill-fg-subtle text-[10px]">{t}</text>
          </g>
        ))}
        {points.map((p, i) => (i % labelEvery === 0 || i === points.length - 1 ? (
          <text key={p.day} x={x(i)} y={H - 6} textAnchor="middle" className="fill-fg-subtle text-[10px]">{shortDate(p.day)}</text>
        ) : null))}
        <motion.path d={area} fill="url(#trend-fill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : DURATION.slow }} />
        <motion.path d={line} fill="none" stroke="var(--color-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round"
          initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduce ? 0 : 0.8, ease: EASE_OUT }} />
        {hp ? (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="var(--color-fg-subtle)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            <circle cx={x(hover)} cy={y(hp.count)} r="4.5" fill="var(--color-accent)" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </g>
        ) : null}
      </svg>
      {hp ? (
        <div className="pointer-events-none absolute top-0 rounded-[12px] border border-line bg-panel-solid px-2.5 py-1.5 text-xs shadow-pop"
          style={{ left: `clamp(0px, calc(${(x(hover) / W) * 100}% - 50px), calc(100% - 100px))` }}>
          <p className="text-fg-subtle">{shortDate(hp.day)}</p>
          <p className="font-semibold text-fg">{tr('{n} incident(s)', { n: hp.count })}</p>
        </div>
      ) : null}
      <SrTable caption={title} rows={points.map((p) => [p.day, p.count])} />
    </div>
  );
}

/** Ring gauge (a single share of 100 %), like a dial: value in [0, 1]. */
export function Ring({ value, label, sub, color = 'var(--color-accent)', size = 132 }) {
  const reduce = useReducedMotion();
  const v = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  const R = 52; const C = 2 * Math.PI * R;
  const ticks = Array.from({ length: 40 }, (_, i) => i);
  return (
    <figure className="flex flex-col items-center gap-2 text-center">
      <svg viewBox="0 0 140 140" width={size} height={size} role="img" aria-label={`${label} : ${Math.round(v * 100)} %`}>
        {ticks.map((t) => {
          const a = (t / 40) * 2 * Math.PI - Math.PI / 2;
          return <line key={t} x1={70 + Math.cos(a) * 64} y1={70 + Math.sin(a) * 64} x2={70 + Math.cos(a) * 67} y2={70 + Math.sin(a) * 67} stroke="var(--color-line-strong)" strokeWidth="1.2" />;
        })}
        <circle cx="70" cy="70" r={R} fill="none" stroke="var(--color-accent-soft)" strokeWidth="11" />
        <motion.circle cx="70" cy="70" r={R} fill="none" stroke={color} strokeWidth="11" strokeLinecap="round" transform="rotate(-90 70 70)"
          strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - v) }}
          transition={{ duration: reduce ? 0 : 0.9, ease: EASE_OUT }} />
        <circle cx="70" cy="70" r="38" fill="#fff" style={{ filter: 'drop-shadow(0 6px 10px rgb(40 40 120 / 0.12))' }} />
        <text x="70" y="74" textAnchor="middle" className="fill-fg font-display text-[24px] font-bold">{Math.round(v * 100)}%</text>
        {sub ? <text x="70" y="90" textAnchor="middle" className="fill-fg-subtle text-[9px]">{sub}</text> : null}
      </svg>
      <figcaption className="text-sm font-medium text-fg-muted">{label}</figcaption>
    </figure>
  );
}
