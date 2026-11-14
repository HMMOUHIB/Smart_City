import { createElement } from 'react';
import { PRIORITY, STATUS, categoryIcon } from '../lib/constants.js';
import { cn } from '../lib/cn.js';
import { Badge, Tooltip } from './ui/misc.jsx';
import { tr } from '../i18n/index.js';

export function StatusBadge({ status, className }) {
  const s = STATUS[status] || { label: status, text: 'text-fg-muted' };
  return (
    <Badge className={cn('border-current/30 bg-current/10', s.text, className)}>
      <span className={cn('size-1.5 rounded-full', s.bg)} aria-hidden="true" />
      <span className="text-fg">{s.label}</span>
    </Badge>
  );
}

export function PriorityBadge({ level, score, className }) {
  if (!level) return <Badge className="border-line text-fg-subtle">—</Badge>;
  const p = PRIORITY[level];
  const badge = (
    <Badge className={cn('border-current/35 bg-current/10', p.text, className)} aria-label={`${tr('Priorité {label}', { label: p.label.toLowerCase() })}${score !== undefined && score !== null ? tr(', score {score} sur 100', { score }) : ''}`}>
      <span className={cn('size-1.5 rounded-full', p.bg)} aria-hidden="true" />
      <span className="text-fg">{p.label}</span>
      {score !== undefined && score !== null ? <span className="font-mono text-[11px] text-fg-muted">{score}</span> : null}
    </Badge>
  );
  return score !== undefined && score !== null ? <Tooltip content={tr('Score de priorité {score}/100', { score })}>{badge}</Tooltip> : badge;
}

export function CategoryIcon({ code, className }) {
  return createElement(categoryIcon(code), { className, 'aria-hidden': true });
}

export function IncidentId({ children, className }) {
  return <code className={cn('rounded border border-line bg-bg/50 px-1.5 py-0.5 font-mono text-[11px] text-fg-muted', className)}>{children}</code>;
}
