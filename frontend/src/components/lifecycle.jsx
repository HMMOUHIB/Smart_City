import { m as motion, useReducedMotion } from 'motion/react';
import { Check, CircleDot } from 'lucide-react';
import { EVENT_LABEL, LIFECYCLE, STATUS } from '../lib/constants.js';
import { dateTime, timeAgo } from '../lib/format.js';
import { DURATION, EASE_OUT } from '../lib/motion.js';
import { cn } from '../lib/cn.js';
import { tr } from '../i18n/index.js';

/** Horizontal 6-step progress. */
export function Lifecycle({ status, compact = false }) {
  const current = LIFECYCLE.indexOf(status);
  return (
    <ol className="grid grid-cols-6" aria-label={tr('Étape {n} sur 6 : {label}', { n: current + 1, label: STATUS[status]?.label })}>
      {LIFECYCLE.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={s} className="relative flex flex-col items-center gap-1.5 text-center" aria-current={active ? 'step' : undefined}>
            {i > 0 ? <span className={cn('absolute right-1/2 top-[7px] h-0.5 w-full', i <= current ? 'bg-accent' : 'bg-line-strong')} aria-hidden="true" /> : null}
            <span className={cn('relative z-10 grid size-4 place-items-center rounded-full border-2',
              done && 'border-accent bg-accent', active && 'border-accent bg-bg shadow-glow', !done && !active && 'border-line-strong bg-bg')} aria-hidden="true" />
            {!compact ? <span className={cn('text-[11px] leading-tight sm:text-xs', active ? 'font-semibold text-fg' : 'text-fg-subtle')}>{STATUS[s].short}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

function eventText(e) {
  if (e.kind === 'STATUS_CHANGED' || ((e.kind === 'ASSIGNED' || e.kind === 'CREATED') && e.to)) {
    return e.kind === 'ASSIGNED' ? tr('Confié à {name}', { name: e.details?.operatorName }) : STATUS[e.to]?.label;
  }
  if (e.kind === 'REASSIGNED') return tr('Réassigné à {name}', { name: e.details?.operatorName });
  if (e.kind === 'MERGED_FROM') return tr("{n} signalement(s) d'un doublon ajoutés", { n: e.details?.reports });
  return null;
}

/** Vertical, animated history of every status change with its timestamp, plus comments. */
export function StatusTimeline({ events = [], comments = [], showActors = true }) {
  const reduce = useReducedMotion();
  const items = [
    ...events.map((e) => ({ type: 'event', at: e.at, e })),
    ...comments.map((c) => ({ type: 'comment', at: c.createdAt, c })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <ol className="relative ml-2 border-l border-line-strong">
      {items.map((it, i) => {
        const isStatus = it.type === 'event' && it.e.to && it.e.from !== it.e.to;
        const color = isStatus ? STATUS[it.e.to]?.bg : it.type === 'comment' ? 'bg-accent' : 'bg-fg-subtle';
        return (
          <motion.li
            key={`${it.type}-${it.at}-${i}`}
            initial={{ opacity: 0, x: reduce ? 0 : -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT, delay: reduce ? 0 : Math.min(i * 0.05, 0.6) }}
            className="relative pb-5 pl-6 last:pb-0"
          >
            <span className={cn('absolute -left-[7px] top-1 grid size-3.5 place-items-center rounded-full ring-4 ring-bg', color)} aria-hidden="true">
              {isStatus && it.e.to === 'CLOSED' ? <Check className="size-2.5 text-bg" /> : null}
            </span>
            {it.type === 'event' ? (
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-sm font-semibold text-fg">{EVENT_LABEL[it.e.kind] || it.e.kind}</p>
                  <time dateTime={it.at} className="text-xs text-fg-subtle" title={dateTime(it.at)}>{dateTime(it.at)}</time>
                </div>
                {eventText(it.e) ? <p className="text-sm text-fg-muted">{eventText(it.e)}</p> : null}
                {it.e.note ? <p className="mt-1 rounded-md border border-line bg-bg/40 px-3 py-2 text-sm text-fg-muted">« {it.e.note} »</p> : null}
                {showActors && it.e.byName ? <p className="text-xs text-fg-subtle">{tr('par {name}', { name: it.e.byName })}</p> : null}
              </div>
            ) : (
              <div className="rounded-md border border-accent/20 bg-accent-soft/40 px-3 py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="flex items-center gap-1.5 text-sm font-semibold"><CircleDot className="size-3.5 text-accent" aria-hidden="true" />{it.c.authorName}</p>
                  <time dateTime={it.at} className="text-xs text-fg-subtle">{timeAgo(it.at)}</time>
                </div>
                <p className="mt-0.5 text-sm text-fg-muted">{it.c.text}</p>
              </div>
            )}
          </motion.li>
        );
      })}
    </ol>
  );
}
