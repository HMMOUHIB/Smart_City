import { m as motion, useReducedMotion } from 'motion/react';
import { useCountUp } from '../hooks/useCountUp.js';
import { PRIORITY } from '../lib/constants.js';
import { cn } from '../lib/cn.js';
import { DURATION, EASE_OUT } from '../lib/motion.js';
import { Panel, Tooltip } from './ui/misc.jsx';
import { locale, tr } from '../i18n/index.js';

export function CountUp({ value, decimals = 0, suffix = '' }) {
  const v = useCountUp(value, { decimals });
  return <>{v.toLocaleString(locale(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</>;
}

export function StatCard({ label, value, decimals = 0, suffix = '', hint, icon: Icon, tone = 'text-accent' }) {
  return (
    <Panel hud className="p-5">
      <div className="flex items-start justify-between gap-3">
        {Icon ? <span className={cn('grid size-11 place-items-center rounded-2xl bg-current/10', tone)}><Icon className="size-[22px]" aria-hidden="true" /></span> : null}
      </div>
      <p className="mt-4 text-sm font-medium text-fg-muted">{label}</p>
      <p className="mt-0.5 font-display text-[34px] font-bold leading-none tabular-nums text-fg sm:text-[40px]">
        {value === null || value === undefined ? '—' : <CountUp value={value} decimals={decimals} suffix={suffix} />}
      </p>
      {hint ? <p className="mt-2 text-xs text-fg-subtle">{hint}</p> : null}
    </Panel>
  );
}

const FACTORS = [ // labels translated at render
  { key: 'category', label: 'Catégorie', weight: 35 },
  { key: 'severity', label: 'Gravité', weight: 30 },
  { key: 'reports', label: 'Signalements', weight: 20 },
  { key: 'age', label: 'Ancienneté', weight: 15 },
];

/** Explainable priority: one stacked bar, each factor's share of the 0-100 score. */
export function PriorityBreakdown({ parts, score, level }) {
  const reduce = useReducedMotion();
  if (!parts) return null;
  const shares = FACTORS.map((f) => ({ ...f, label: tr(f.label), points: Math.round(parts[f.key] * f.weight * 10) / 10 }));
  const opacity = [1, 0.75, 0.55, 0.38];
  const p = PRIORITY[level] || PRIORITY.LOW;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <p className="text-sm text-fg-muted">{tr('Score')} <span className="font-display text-2xl font-semibold text-fg">{score}</span><span className="text-fg-subtle">/100</span></p>
        <p className={cn('text-sm font-semibold', p.text)}>{p.label}</p>
      </div>
      <div className="relative flex h-3 overflow-hidden rounded-full bg-accent-soft" role="img" aria-label={shares.map((s) => tr('{label} {points} points', { label: s.label, points: s.points })).join(', ')}>
        {shares.map((s, i) => (
          <Tooltip key={s.key} content={tr('{label} : {points} pts (max {max})', { label: s.label, points: s.points, max: s.weight })}>
            <motion.span
              className={cn('h-full', p.bg)}
              style={{ opacity: opacity[i] }}
              initial={{ width: 0 }}
              animate={{ width: `${s.points}%` }}
              transition={{ duration: reduce ? 0 : DURATION.slow, ease: EASE_OUT, delay: reduce ? 0 : i * 0.06 }}
            />
          </Tooltip>
        ))}
        {/* level thresholds */}
        <span className="absolute inset-y-0 left-[40%] w-px bg-fg-subtle/60" aria-hidden="true" />
        <span className="absolute inset-y-0 left-[70%] w-px bg-fg-subtle/60" aria-hidden="true" />
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        {shares.map((s, i) => (
          <li key={s.key} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-fg-muted"><span className={cn('size-2 rounded-sm', p.bg)} style={{ opacity: opacity[i] }} aria-hidden="true" />{s.label}</span>
            <span className="font-mono text-fg">{s.points}<span className="text-fg-subtle">/{s.weight}</span></span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-fg-subtle">{tr('Basse < 40 · Moyenne < 70 · Haute ≥ 70 — recalculé chaque heure.')}</p>
    </div>
  );
}
