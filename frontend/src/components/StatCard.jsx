import { cn } from '../lib/cn.js';
import { glow } from '../lib/glow.js';

/** Bento stat tile: tinted icon, big number, hint and optional progress bar. `tone` is a CSS colour. */
export function StatCard({ icon: Icon, label, value, hint, progress, tone = 'var(--color-accent)', className }) {
  return (
    <div onPointerMove={glow} style={{ '--tone': tone }}
      className={cn('card-xl glow-card flex flex-col gap-3 rounded-[22px] p-4 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">{label}</span>
        <span className="grid size-9 place-items-center rounded-xl" style={{ background: 'color-mix(in srgb, var(--tone) 14%, white)', color: 'var(--tone)' }}><Icon className="size-[18px]" aria-hidden="true" /></span>
      </div>
      <p className="font-display text-3xl font-semibold leading-none tabular-nums">{value}</p>
      {progress != null ? <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, progress)}%`, background: 'var(--tone)' }} /></div> : null}
      {hint ? <p className="text-xs text-fg-muted">{hint}</p> : null}
    </div>
  );
}
