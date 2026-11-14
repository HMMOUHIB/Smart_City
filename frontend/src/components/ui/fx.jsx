// Small visual pieces adapted from Uiverse.io (MIT). Styles in index.css, authors in CREDITS.md.
import { cn } from '../../lib/cn.js';

/** Radar sweep (Javierrocadev). Decorative: pass `label` only when it carries meaning. */
export function Radar({ size = 120, blips = [[30, 28], [72, 64]], className, label }) {
  return (
    <div className={cn('radar', className)} style={{ width: size }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {[0.33, 0.66, 1].map((r) => <span key={r} className="radar__ring" style={{ width: `${r * 100}%`, height: `${r * 100}%` }} />)}
      <span className="radar__sweep" />
      {blips.map(([x, y], i) => <span key={i} className="radar__dot" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 1.1}s` }} />)}
    </div>
  );
}

/**
 * Segmented choice (Saiyed-Tanvir): radio buttons under the hood, so arrows and screen readers work.
 * options: [{ value, label, hint? }]
 */
export function Segmented({ name, value, onChange, options, className, color = 'var(--color-accent)', label }) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="radiogroup" aria-label={label} className={cn('segmented', className)} style={{ '--n': options.length, '--i': index, '--sc': color }}>
      {options.map((o) => (
        <label key={o.value} data-checked={o.value === value} className="flex cursor-pointer flex-col items-center justify-center px-2 py-2 text-center has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-fg">
          <input type="radio" className="sr-only" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
          <span className="text-sm font-semibold leading-tight">{o.label}</span>
          {o.hint ? <span className="mt-0.5 text-[11px] font-medium leading-tight opacity-80">{o.hint}</span> : null}
        </label>
      ))}
      <span className="segmented__sel" aria-hidden="true" />
    </div>
  );
}
