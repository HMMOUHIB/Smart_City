import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Circle, Clock, Copy, MapPin, Power, ShieldCheck, UserCheck, UserPlus, Users as UsersIcon, Wrench } from 'lucide-react';
import { StatCard } from '../../components/StatCard.jsx';
import { useAuth } from '../../features/auth/AuthProvider.jsx';
import { useAdminMutation, useUsers, useZones } from '../../features/incidents/queries.js';
import { toastError } from '../../lib/toast.js';
import { api } from '../../lib/api.js';
import { describeError } from '../../lib/errors.js';
import { ROLE, ROLES } from '../../lib/constants.js';
import { dateTime } from '../../lib/format.js';
import { cn } from '../../lib/cn.js';
import { Button } from '../../components/ui/button.jsx';
import { Field, Input, Select } from '../../components/ui/form.jsx';
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/misc.jsx';
import { ConfirmDialog, Dialog, DialogContent } from '../../components/ui/dialog.jsx';
import { ErrorState, PageHeader } from '../../components/states.jsx';
import { glow } from '../../lib/glow.js';
import { tr } from '../../i18n/index.js';

const blank = { name: '', email: '', password: '', zone: '' };

function NewOperator({ open, onOpenChange }) {
  const { data: zones = [] } = useZones();
  const [form, setForm] = useState(blank);
  const [error, setError] = useState(null);
  const create = useAdminMutation((body) => api.post('/admin/operators', body), [['users']]);
  const info = describeError(error);
  const fieldError = (f) => (info?.field === f ? info.message : null);
  const submit = (e) => {
    e.preventDefault();
    setError(null);
    create.mutate({ ...form, zone: form.zone || undefined }, {
      onSuccess: () => { toast.success(tr('Opérateur créé'), { description: tr('{name} peut se connecter avec {email}.', { name: form.name, email: form.email }) }); setForm(blank); onOpenChange(false); },
      onError: setError,
    });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={tr('Ajouter un opérateur')} description={tr('Il pourra examiner, traiter et clôturer les incidents.')}>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Field label={tr('Nom')} error={fieldError('name')}><Input required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={tr('E-mail')} error={fieldError('email')}><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label={tr('Mot de passe initial')} hint={tr('8 caractères minimum, à communiquer à l\'opérateur')} error={fieldError('password')}><Input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          <Field label={tr('Zone')} optional>
            <Select value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })}>
              <option value="">—</option>
              {zones.map((z) => <option key={z.name} value={z.name}>{z.name}</option>)}
            </Select>
          </Field>
          {error && !info?.field ? <p role="alert" className="text-sm text-danger">{info.message}</p> : null}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>{tr('Annuler')}</Button><Button type="submit" loading={create.isPending}>{tr('Créer l\'opérateur')}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Compact profile card: abstract banner, overlapping avatar, role badge, 3 icon stats, call-to-action. Disabled accounts turn dark.
const BANNER = {
  CITIZEN: 'radial-gradient(circle at 20% 30%, #7dd3fc, transparent 45%), radial-gradient(circle at 80% 70%, #a78bfa, transparent 50%), linear-gradient(135deg, #2e8ff0, #7a5cff)',
  OPERATOR: 'radial-gradient(circle at 25% 70%, #fde047, transparent 45%), radial-gradient(circle at 75% 25%, #fb7185, transparent 50%), linear-gradient(135deg, #f59e0b, #ef4444)',
  ADMIN: 'radial-gradient(circle at 25% 30%, #86efac, transparent 45%), radial-gradient(circle at 80% 75%, #67e8f9, transparent 50%), linear-gradient(135deg, #16a34a, #2e8ff0)',
};
const ROLE_ICON = { CITIZEN: UsersIcon, OPERATOR: Wrench, ADMIN: ShieldCheck };
function UserCard({ u, isMe, onToggle }) {
  const off = !u.active;
  const RoleIcon = ROLE_ICON[u.role];
  const stat = (Icon, color, value, label) => (
    <div className="min-w-0 text-center">
      <p className="flex items-center justify-center gap-1 text-sm font-semibold"><Icon className="size-3.5 shrink-0" style={{ color }} aria-hidden="true" /><span className="truncate">{value}</span></p>
      <p className={cn('mt-0.5 text-[11px]', off ? 'text-white/50' : 'text-fg-subtle')}>{label}</p>
    </div>
  );
  return (
    <li onPointerMove={glow} className={cn('glow-card rounded-[28px] border p-2 transition-[transform,box-shadow] duration-200 hover:-translate-y-1',
      off ? 'border-white/10 bg-[#15162b] text-white shadow-[0_20px_40px_-20px_rgb(10_10_40/0.8)]' : 'border-white bg-white shadow-[0_1px_2px_rgb(30_36_90/0.05),0_18px_36px_-20px_rgb(40_44_120/0.45)]')}>
      <div className="relative h-24 overflow-hidden rounded-[22px]" style={{ background: BANNER[u.role] }}>
        <span className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-fg shadow-sm backdrop-blur"><RoleIcon className="size-3.5 text-accent" aria-hidden="true" />{ROLE[u.role]}</span>
      </div>
      <div className="relative -mt-8 flex items-end justify-between gap-2 px-3">
        <span className={cn('grid size-16 place-items-center rounded-full border-4 bg-gradient-to-br from-accent to-st-assigned text-2xl font-bold text-white shadow-md', off ? 'border-[#15162b]' : 'border-white')}>{u.name[0]}</span>
        <button type="button" aria-label={tr("Copier l'e-mail")} title={tr("Copier l'e-mail")} onClick={() => navigator.clipboard?.writeText(u.email).then(() => toast.success(tr('E-mail copié')))}
          className={cn('mb-1 grid size-9 place-items-center rounded-full border transition-colors', off ? 'border-white/15 text-white/70 hover:bg-white/10' : 'border-line text-fg-subtle hover:bg-accent-soft hover:text-accent')}><Copy className="size-4" /></button>
      </div>
      <div className="mt-2 px-3">
        <h3 className="truncate font-semibold">{u.name}</h3>
        <p className={cn('truncate text-xs', off ? 'text-white/50' : 'text-fg-subtle')}>{u.email}</p>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 px-3">
        {stat(Circle, off ? '#9ca3af' : '#16a34a', off ? tr('Désactivé') : tr('Actif'), tr('Statut'))}
        {stat(MapPin, '#2e8ff0', u.zone || '—', tr('Zone'))}
        {stat(Clock, '#a78bfa', dateTime(u.createdAt).split(',')[0], tr('Inscrit'))}
      </div>
      <div className="mt-4 flex gap-2">
        <a href={`mailto:${u.email}`} className="grid h-11 flex-1 place-items-center rounded-full bg-gradient-to-b from-[#6d5ff8] to-[#5242ef] text-sm font-semibold text-white shadow-[0_10px_20px_-10px_rgb(82_66_239/0.8)] transition-[filter,transform] hover:brightness-110 active:scale-[0.98]">{tr('Contacter')}</a>
        {isMe ? <span className={cn('grid h-11 place-items-center rounded-full px-4 text-xs', off ? 'text-white/50' : 'text-fg-subtle')}>{tr('Vous')}</span>
          : <button type="button" aria-label={off ? tr('Réactiver') : tr('Désactiver')} title={off ? tr('Réactiver') : tr('Désactiver')} onClick={() => onToggle(u)}
            className={cn('grid size-11 place-items-center rounded-full border transition-colors', off ? 'border-white/15 text-success hover:bg-success/15' : 'border-line text-fg-subtle hover:border-danger/30 hover:bg-danger/10 hover:text-danger')}><Power className="size-4" /></button>}
      </div>
    </li>
  );
}

export default function Users() {
  const { user: me } = useAuth();
  const [role, setRole] = useState('ALL');
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const { data, error, isLoading, refetch } = useUsers(role === 'ALL' ? undefined : role);
  const toggle = useAdminMutation(({ id, active }) => api.patch(`/admin/users/${id}`, { active }), [['users'], ['operators']]);

  const [q, setQ] = useState('');
  const { data: all = [] } = useUsers(undefined);
  const shown = useMemo(() => (data || []).filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase())), [data, q]);
  const onToggle = (u) => (u.active ? setConfirm(u) : toggle.mutate({ id: u.id, active: true }, { onSuccess: () => toast.success(tr('{name} réactivé', { name: u.name })), onError: toastError }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={tr('Administration')} title={tr('Utilisateurs')} description={tr('Citoyens, opérateurs et administrateurs. Un compte désactivé ne peut plus se connecter.')}
        actions={<Button onClick={() => setCreating(true)}><UserPlus /> {tr('Ajouter un opérateur')}</Button>} />
      {error ? <ErrorState error={error} onRetry={refetch} /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard icon={UsersIcon} label={tr('Comptes')} value={all.length} hint={tr('{n} actifs', { n: all.filter((u) => u.active).length })} progress={all.length ? (all.filter((u) => u.active).length / all.length) * 100 : 0} />
            <StatCard icon={UserCheck} label={ROLES.CITIZEN} value={all.filter((u) => u.role === 'CITIZEN').length} tone="var(--color-st-assigned)" />
            <StatCard icon={Wrench} label={ROLES.OPERATOR} value={all.filter((u) => u.role === 'OPERATOR').length} tone="var(--color-warning)" />
            <StatCard icon={ShieldCheck} label={ROLES.ADMIN} value={all.filter((u) => u.role === 'ADMIN').length} tone="var(--color-success)" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Input className="max-w-xs" placeholder={tr('Rechercher un nom, un e-mail…')} value={q} onChange={(e) => setQ(e.target.value)} />
            <Tabs value={role} onValueChange={setRole}>
              <TabsList aria-label={tr('Filtrer par rôle')}>
                <TabsTrigger value="ALL">{tr('Tous')}</TabsTrigger>
                {Object.keys(ROLE).map((k) => <TabsTrigger key={k} value={k}>{ROLES[k]}</TabsTrigger>)}
              </TabsList>
            </Tabs>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {isLoading ? Array.from({ length: 6 }, (_, i) => <li key={i} className="h-80 animate-pulse rounded-[28px] bg-white/60" />) : shown.map((u) => <UserCard key={u.id} u={u} isMe={u.id === me.id} onToggle={onToggle} />)}
          </ul>
        </>
      )}
      <NewOperator open={creating} onOpenChange={setCreating} />
      <ConfirmDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} danger
        title={tr('Désactiver {name} ?', { name: confirm?.name })} description={tr('Cette personne ne pourra plus se connecter. Vous pourrez réactiver le compte à tout moment.')}
        confirmLabel={tr('Désactiver')} loading={toggle.isPending}
        onConfirm={() => toggle.mutate({ id: confirm.id, active: false }, {
          onSuccess: () => { toast.success(tr('{name} désactivé', { name: confirm.name }), { action: { label: tr('Annuler'), onClick: () => toggle.mutate({ id: confirm.id, active: true }) } }); setConfirm(null); },
          onError: (e) => { setConfirm(null); toastError(e); },
        })} />
    </div>
  );
}
