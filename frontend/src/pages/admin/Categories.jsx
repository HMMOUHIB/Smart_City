import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check, Pencil, Plus, X } from 'lucide-react';
import { keys, useAdminMutation, useCategories } from '../../features/incidents/queries.js';
import { toastError } from '../../lib/toast.js';
import { api } from '../../lib/api.js';
import { describeError } from '../../lib/errors.js';
import { cn } from '../../lib/cn.js';
import { Button } from '../../components/ui/button.jsx';
import { Field, Input } from '../../components/ui/form.jsx';
import { Badge, Panel, Tooltip } from '../../components/ui/misc.jsx';
import { ConfirmDialog, Dialog, DialogContent } from '../../components/ui/dialog.jsx';
import { ErrorState, PageHeader } from '../../components/states.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { IncidentId } from '../../components/badges.jsx';
import { IncidentArt } from '../../components/IncidentArt.jsx';
import { tr } from '../../i18n/index.js';

const invalidate = [keys.categories, ['incidents'], ['stats']];

function WeightBar({ value }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-bg/70"><span className="block h-full rounded-full bg-accent" style={{ width: `${value * 100}%` }} /></span>
      <span className="font-mono text-xs">{Number(value).toFixed(2)}</span>
    </span>
  );
}

const focusOnMount = (el) => el?.focus();

/** Inline edit: label + weight in the row, Enter saves, Escape cancels. */
function EditRow({ cat, onDone }) {
  const [label, setLabel] = useState(cat.rawLabel ?? cat.label); // edit the stored text, not its translation
  const [weight, setWeight] = useState(cat.weight);
  const save = useAdminMutation((body) => api.put(`/admin/categories/${cat.code}`, body), invalidate);
  const submit = (e) => {
    e?.preventDefault();
    if (label.trim().length < 2) return;
    save.mutate({ label: label.trim(), weight: Number(weight) }, { onSuccess: () => { toast.success(tr('Catégorie enregistrée'), { description: tr('Les priorités des incidents ouverts seront recalculées.') }); onDone(); }, onError: toastError });
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-3">
      <Input ref={focusOnMount} aria-label={tr('Libellé')} className="h-8 w-56" value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && onDone()} />
      <label className="flex items-center gap-2 text-xs text-fg-muted">{tr('Poids')}
        <input type="range" min="0" max="1" step="0.05" value={weight} onChange={(e) => setWeight(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && onDone()} aria-label={tr('Poids')} className="w-28" />
        <span className="w-8 font-mono text-fg">{Number(weight).toFixed(2)}</span>
      </label>
      <Button type="submit" size="icon-sm" aria-label={tr('Enregistrer')} loading={save.isPending}><Check /></Button>
      <Button type="button" size="icon-sm" variant="ghost" aria-label={tr('Annuler')} onClick={onDone}><X /></Button>
    </form>
  );
}

function NewCategory({ open, onOpenChange }) {
  const [form, setForm] = useState({ code: '', label: '', weight: 0.5 });
  const [error, setError] = useState(null);
  const create = useAdminMutation((body) => api.post('/admin/categories', body), invalidate);
  const info = describeError(error);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={tr('Nouvelle catégorie')} description={tr('Le poids (0 à 1) compte pour 35 % du score de priorité.')}>
        <form className="flex flex-col gap-4" onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          create.mutate({ code: form.code.trim().toUpperCase(), label: form.label.trim(), weight: Number(form.weight) }, {
            onSuccess: () => { toast.success(tr('Catégorie ajoutée')); setForm({ code: '', label: '', weight: 0.5 }); onOpenChange(false); },
            onError: setError,
          });
        }}>
          <Field label={tr('Code')} hint={tr('Lettres majuscules, chiffres et _ (ex. GRAFFITI)')} error={info?.field === 'code' ? info.message : null}>
            <Input required pattern="[A-Za-z0-9_]{2,30}" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          </Field>
          <Field label={tr('Libellé')} error={info?.field === 'label' ? info.message : null}><Input required minLength={2} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></Field>
          <Field label={tr('Poids : {w}', { w: Number(form.weight).toFixed(2) })}><input type="range" min="0" max="1" step="0.05" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} /></Field>
          {error && !info?.field ? <p role="alert" className="text-sm text-danger">{info.message}</p> : null}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>{tr('Annuler')}</Button><Button type="submit" loading={create.isPending}>{tr('Ajouter')}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Categories() {
  const { data, error, isLoading, refetch } = useCategories();
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const toggle = useAdminMutation(({ code, active }) => api.put(`/admin/categories/${code}`, { active }), invalidate);

  const columns = useMemo(() => [
    {
      accessorKey: 'label', header: () => tr('Catégorie'),
      cell: ({ row }) => (editing === row.original.code ? <EditRow cat={row.original} onDone={() => setEditing(null)} /> : (
        <span className="flex items-center gap-3">
          <IncidentArt code={row.original.code} seed={row.original.code} size={52} className="-my-1" />
          <span><span className="block font-medium">{row.original.label}</span><IncidentId>{row.original.code}</IncidentId></span>
        </span>
      )),
    },
    { accessorKey: 'weight', header: () => tr('Poids'), cell: ({ row }) => (editing === row.original.code ? null : <WeightBar value={row.original.weight} />) },
    { accessorKey: 'active', header: () => tr('État'), cell: ({ getValue }) => <Badge className={cn(getValue() !== false ? 'border-success/40 text-success' : 'border-line-strong text-fg-subtle')}>{getValue() !== false ? tr('Active') : tr('Inactive')}</Badge> },
    {
      id: 'actions', header: '', enableSorting: false, meta: { className: 'text-right whitespace-nowrap' },
      cell: ({ row }) => (editing === row.original.code ? null : (
        <span className="inline-flex gap-1">
          <Tooltip content={tr('Modifier')}><Button size="icon-sm" variant="ghost" aria-label={tr('Modifier {name}', { name: row.original.label })} onClick={() => setEditing(row.original.code)}><Pencil /></Button></Tooltip>
          <Button size="sm" variant="ghost" onClick={() => (row.original.active !== false ? setConfirm(row.original) : toggle.mutate({ code: row.original.code, active: true }, { onSuccess: () => toast.success(tr('Catégorie réactivée')), onError: toastError }))}>
            {row.original.active !== false ? tr('Désactiver') : tr('Activer')}
          </Button>
        </span>
      )),
    },
  ], [editing, toggle]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={tr('Administration')} title={tr('Catégories d\'incidents')} description={tr('Le poids de chaque catégorie compte pour 35 % du score de priorité. Les incidents ouverts sont recalculés chaque heure.')}
        actions={<Button onClick={() => setCreating(true)}><Plus /> {tr('Nouvelle catégorie')}</Button>} />
      {error ? <ErrorState error={error} onRetry={refetch} /> : (
        <Panel className="overflow-hidden"><DataTable columns={columns} data={data} loading={isLoading} searchPlaceholder={tr('Rechercher une catégorie…')} initialSort={[{ id: 'weight', desc: true }]} /></Panel>
      )}
      <NewCategory open={creating} onOpenChange={setCreating} />
      <ConfirmDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} danger
        title={tr('Désactiver « {name} » ?', { name: confirm?.label })} description={tr('Les citoyens ne pourront plus choisir cette catégorie. Les incidents existants restent visibles.')}
        confirmLabel={tr('Désactiver')} loading={toggle.isPending}
        onConfirm={() => toggle.mutate({ code: confirm.code, active: false }, {
          onSuccess: () => { toast.success(tr('Catégorie désactivée'), { action: { label: tr('Annuler'), onClick: () => toggle.mutate({ code: confirm.code, active: true }) } }); setConfirm(null); },
          onError: (e) => { setConfirm(null); toastError(e); },
        })} />
    </div>
  );
}
