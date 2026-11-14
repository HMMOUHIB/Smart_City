import * as T from '@radix-ui/react-tabs';
import * as Tip from '@radix-ui/react-tooltip';
import { cn } from '../../lib/cn.js';

/** Glass panel; `hud` switches to the elevated porcelain card (.card-xl). */
export function Panel({ className, as: Comp = 'section', hud = false, ...props }) {
  return <Comp className={cn(hud ? 'card-xl' : 'glass rounded-lg', className)} {...props} />;
}

export function Badge({ className, ...props }) {
  return <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold', className)} {...props} />;
}

export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-shimmer rounded-md bg-[linear-gradient(90deg,rgb(91_76_245/0.05)_0%,rgb(91_76_245/0.11)_50%,rgb(91_76_245/0.05)_100%)] bg-[length:200%_100%]', className)}
      {...props}
    />
  );
}

export function Progress({ value, className, label }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-accent-soft', className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-200 ease-out" style={{ width: `${pct}%` }} />
    </div>
  );
}

export const Tabs = T.Root;
export function TabsList({ className, ...props }) {
  // Pill track; the active tab becomes a raised violet pill.
  return <T.List className={cn('inline-flex gap-0.5 rounded-full border border-line bg-white/70 p-1 shadow-[inset_0_1px_2px_rgb(36_44_96/0.06)] backdrop-blur', className)} {...props} />;
}
export function TabsTrigger({ className, ...props }) {
  return (
    <T.Trigger
      className={cn('inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold text-fg-muted transition-[background,color,box-shadow] duration-150 hover:text-fg data-[state=active]:bg-[linear-gradient(180deg,#6d5ff8,#5242ef)] data-[state=active]:text-white data-[state=active]:shadow-[0_8px_18px_-8px_rgb(82_66_239/0.8)] data-[state=active]:[&_.text-fg-subtle]:text-white/75', className)}
      {...props}
    />
  );
}
export const TabsContent = T.Content;

export const TooltipProvider = Tip.Provider;
export function Tooltip({ content, children, side = 'top' }) {
  return (
    <Tip.Root>
      <Tip.Trigger asChild>{children}</Tip.Trigger>
      <Tip.Portal>
        <Tip.Content side={side} sideOffset={6} className="anim-tip z-50 rounded-lg bg-ink/95 px-2.5 py-1.5 text-xs font-medium text-white shadow-pop">
          {content}
        </Tip.Content>
      </Tip.Portal>
    </Tip.Root>
  );
}

export function Kbd({ children }) {
  return <kbd className="keycap">{children}</kbd>;
}

// Table primitives (used with TanStack Table)
export const Table = ({ className, ...p }) => <div className="w-full overflow-x-auto"><table className={cn('w-full border-collapse text-sm', className)} {...p} /></div>;
export const THead = (p) => <thead className="border-b border-line" {...p} />;
export const TBody = (p) => <tbody className="[&_tr:last-child]:border-0" {...p} />;
export const Tr = ({ className, ...p }) => <tr className={cn('border-b border-line transition-colors duration-150', className)} {...p} />;
export const Th = ({ className, ...p }) => <th className={cn('h-11 px-4 text-left align-middle text-xs font-semibold uppercase tracking-wider text-fg-subtle whitespace-nowrap', className)} {...p} />;
export const Td = ({ className, ...p }) => <td className={cn('px-4 py-3 align-middle', className)} {...p} />;
