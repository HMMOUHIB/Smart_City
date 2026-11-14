// Dialog + Sheet (drawer) on Radix: focus trap, Escape to close, focus restored on close.
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn.js';
import { Button } from './button.jsx';
import { tr } from '../../i18n/index.js';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;
export const Sheet = D.Root;

function Overlay() {
  return <D.Overlay className="anim-overlay fixed inset-0 z-50 bg-[rgb(30_28_70/0.28)] backdrop-blur-[6px]" />;
}

export function DialogContent({ className, children, title, description, hideTitle = false, ...props }) {
  return (
    <D.Portal>
      <Overlay />
      <D.Content
        className={cn('anim-dialog glass fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl bg-panel-solid/97 p-6 shadow-pop focus:outline-none', className)}
        {...props}
      >
        <D.Title className={cn('font-display text-lg font-semibold', hideTitle && 'sr-only')}>{title}</D.Title>
        {description ? <D.Description className="mt-1 text-sm text-fg-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
        <div className={hideTitle ? '' : 'mt-4'}>{children}</div>
        <D.Close asChild>
          <Button variant="ghost" size="icon-sm" className="absolute right-3 top-3" aria-label={tr('Fermer')}><X /></Button>
        </D.Close>
      </D.Content>
    </D.Portal>
  );
}

export function SheetContent({ className, children, title, description, side = 'right', ...props }) {
  return (
    <D.Portal>
      <Overlay />
      <D.Content
        // Focus the panel itself (still trapped inside), not the close button.
        onOpenAutoFocus={(e) => { e.preventDefault(); e.currentTarget?.focus?.(); }}
        tabIndex={-1}
        className={cn(
          'glass fixed z-50 flex flex-col bg-panel-solid/95 shadow-pop focus:outline-none',
          side === 'right' && 'anim-sheet-right inset-y-0 right-0 w-full max-w-2xl border-y-0 border-r-0',
          side === 'bottom' && 'anim-sheet-bottom inset-x-0 bottom-0 max-h-[90dvh] rounded-t-xl',
          className,
        )}
        {...props}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <D.Title className="truncate font-display text-lg font-semibold">{title}</D.Title>
            {description ? <D.Description className="text-sm text-fg-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          </div>
          <D.Close asChild>
            <Button variant="ghost" size="icon-sm" aria-label={tr('Fermer le panneau')}><X /></Button>
          </D.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </D.Content>
    </D.Portal>
  );
}

/** Confirmation for destructive or irreversible actions. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, danger = false, loading = false, onConfirm }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={description} className="max-w-md">
        <div className="flex justify-end gap-2">
          <DialogClose asChild><Button variant="ghost">{tr('Annuler')}</Button></DialogClose>
          <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
