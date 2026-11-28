// Incident types as toggle buttons (same cards as before). `open` is the one type whose levels are shown.
import { Check } from 'lucide-react';
import { categoryIcon } from '../../lib/constants.js';
import { cn } from '../../lib/cn.js';
import { Skeleton } from '../../components/ui/misc.jsx';

export function IncidentTypeList({ categories, selected, open, onToggle }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {!categories ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-28" />) : categories.map((c) => {
        const Icon = categoryIcon(c.code);
        const on = selected === c.code;
        return (
          <button key={c.code} type="button" aria-expanded={open === c.code} aria-controls="severity-levels" onClick={() => onToggle(c.code)}
            className={cn('group relative flex flex-col items-start gap-3 rounded-lg border p-4 text-left transition-[border-color,background,box-shadow] duration-150',
              on ? 'border-accent bg-accent-soft shadow-glow' : 'border-line bg-panel hover:border-line-strong hover:bg-panel-hover')}>
            <span className={cn('grid size-12 place-items-center rounded-md transition-colors duration-150', on ? 'bg-accent text-accent-fg' : 'bg-bg/60 text-fg-muted group-hover:text-accent')}>
              <Icon className="size-7" aria-hidden="true" />
            </span>
            <span className="text-sm font-medium leading-snug">{c.label}</span>
            {on ? <Check className="absolute right-3 top-3 size-4 text-accent" aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
}
