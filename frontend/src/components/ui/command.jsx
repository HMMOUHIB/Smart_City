// Command palette (Ctrl/Cmd + K) built on cmdk, inside an accessible Radix dialog.
import { Command } from 'cmdk';
import { Search } from 'lucide-react';
import { Dialog, DialogContent } from './dialog.jsx';
import { tr } from '../../i18n/index.js';

export function CommandDialog({ open, onOpenChange, placeholder, children }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={tr('Recherche rapide')} hideTitle className="max-w-xl overflow-hidden p-0">
        <Command label={tr('Recherche rapide')} className="flex flex-col" loop>
          <div className="flex items-center gap-2 border-b border-line px-4">
            <Search className="size-4 text-fg-subtle" aria-hidden="true" />
            <Command.Input placeholder={placeholder} className="h-12 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-fg-subtle" />
          </div>
          <Command.List className="max-h-80 overflow-y-auto p-2">
            <Command.Empty className="px-3 py-6 text-center text-sm text-fg-muted">{tr('Aucun résultat.')}</Command.Empty>
            {children}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export function CommandGroup({ heading, children }) {
  return <Command.Group heading={heading} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-fg-subtle">{children}</Command.Group>;
}

export function CommandItem({ children, onSelect, value }) {
  return (
    <Command.Item value={value} onSelect={onSelect} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm text-fg-muted data-[selected=true]:bg-panel-hover data-[selected=true]:text-fg">
      {children}
    </Command.Item>
  );
}
