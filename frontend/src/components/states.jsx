// Loading, empty and error states: every data view uses these (no silent failure).
import { AlertTriangle, RefreshCw, SearchX, WifiOff, Lock } from 'lucide-react';
import { m as motion, useReducedMotion } from 'motion/react';
import { describeError } from '../lib/errors.js';
import { DURATION, EASE_OUT } from '../lib/motion.js';
import { Button } from './ui/button.jsx';
import { Panel, Skeleton } from './ui/misc.jsx';
import { tr } from '../i18n/index.js';

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-accent"><span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />{eyebrow}</p> : null}
        <h1 className="font-display text-[28px] font-bold leading-tight text-fg sm:text-[34px]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-sm text-fg-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function EmptyState({ icon: Icon = SearchX, title, description, action, className = '' }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DURATION.base, ease: EASE_OUT }}
      className={`flex flex-col items-center gap-3 rounded-[24px] border border-dashed border-line-strong bg-white/50 px-6 py-12 text-center ${className}`}
    >
      <div className="grid size-12 place-items-center rounded-full bg-accent-soft text-accent"><Icon className="size-5" aria-hidden="true" /></div>
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      {description ? <p className="max-w-md text-sm text-fg-muted">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </motion.div>
  );
}

export function ErrorState({ error, onRetry, className = '' }) {
  const info = describeError(error);
  if (!info) return null;
  const Icon = error.status === 0 ? WifiOff : error.status === 403 ? Lock : AlertTriangle;
  return (
    <div role="alert" className={`flex flex-col items-center gap-3 rounded-[24px] border border-danger/30 bg-danger/5 px-6 py-10 text-center ${className}`}>
      <div className="grid size-12 place-items-center rounded-full bg-danger/10 text-danger"><Icon className="size-5" aria-hidden="true" /></div>
      <h2 className="font-display text-lg font-semibold">{info.title}</h2>
      <p className="max-w-md text-sm text-fg-muted">{info.message}</p>
      {info.requestId ? <p className="font-mono text-xs text-fg-subtle">{tr('Référence :')} {info.requestId}</p> : null}
      {onRetry && error.status !== 403 && error.status !== 404 ? (
        <Button variant="secondary" onClick={onRetry} className="mt-1"><RefreshCw /> {tr('Réessayer')}</Button>
      ) : null}
    </div>
  );
}

/** Inline error under a form or an action (not a whole page). */
export function InlineError({ error }) {
  const info = describeError(error);
  if (!info) return null;
  return (
    <div role="alert" className="rounded-[14px] border border-danger/35 bg-danger/8 px-3.5 py-2.5 text-sm">
      <p className="font-semibold text-danger">{info.title}</p>
      <p className="text-fg-muted">{info.message}</p>
      {info.requestId ? <p className="mt-1 font-mono text-[11px] text-fg-subtle">{tr('Réf.')} {info.requestId}</p> : null}
    </div>
  );
}

export function CardSkeletons({ count = 3, className = 'h-36' }) {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label={tr('Chargement')}>
      {Array.from({ length: count }, (_, i) => <Skeleton key={i} className={className} />)}
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]" aria-busy="true" aria-label={tr('Chargement')}>
      <div className="grid gap-5"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-72" /><Skeleton className="h-40" /></div>
      <div className="grid gap-5"><Skeleton className="h-48" /><Skeleton className="h-64" /></div>
    </div>
  );
}

export function PanelSkeleton({ className = 'h-64' }) {
  return <Panel className={`p-5 ${className}`} aria-busy="true"><Skeleton className="mb-4 h-5 w-1/3" /><Skeleton className="h-[calc(100%-2.25rem)]" /></Panel>;
}
