// Operator Kanban: one column per lifecycle state. Only the NEXT column accepts a drop (the server
// enforces the same rule). Moves are optimistic and roll back with an explanation if refused.
import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { m as motion, LayoutGroup, useReducedMotion } from 'motion/react';
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useDraggable, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, ArrowRight, Box, CheckCircle2, Inbox, UserX, RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import { IconBoard, IconDistricts, IconJoin, IconVoices } from '../../components/icons.jsx';
import { useAuth } from '../../features/auth/AuthProvider.jsx';
import { keys, useCategories, useIncidents, useOperators, useZones } from '../../features/incidents/queries.js';
import { IncidentDetail } from '../../features/incidents/IncidentDetail.jsx';
import { toastError } from '../../lib/toast.js';
import { api } from '../../lib/api.js';
import { LIFECYCLE, PRIORITY, STATUS, ACTION_LABEL } from '../../lib/constants.js';
import { timeAgo } from '../../lib/format.js';
import { DURATION, EASE_OUT, SPRING } from '../../lib/motion.js';
import { cn } from '../../lib/cn.js';
import { StatCard } from '../../components/StatCard.jsx';
import { Button } from '../../components/ui/button.jsx';
import { Field, Input, Select, Textarea } from '../../components/ui/form.jsx';
import { Dialog, DialogContent, Sheet, SheetContent } from '../../components/ui/dialog.jsx';
import { Kbd, Skeleton, Tabs, TabsList, TabsTrigger, Tooltip } from '../../components/ui/misc.jsx';
import { EmptyState, ErrorState, PageHeader } from '../../components/states.jsx';
import { IncidentId } from '../../components/badges.jsx';
import { IncidentArt } from '../../components/IncidentArt.jsx';
import { toneOf } from '../../lib/categoryTone.js';
import { IncidentsMap } from '../../components/map/index.jsx';
import { IsoCity, IsoLegend } from '../../components/city/IsoCity.jsx';
import { tr } from '../../i18n/index.js';
import { getLang } from '../../i18n/index.js';

const next = (s) => LIFECYCLE[LIFECYCLE.indexOf(s) + 1] || null;
// A pointer drag ends with a click on the card: ignore that click.
let lastDropAt = 0;

// May this user move this card to the next column? (UI hint; the server decides.)
function canAdvance(user, incident) {
  const to = next(incident.status);
  if (!to) return false;
  if (['REVIEWED', 'ASSIGNED'].includes(to)) return true;
  return user.role === 'ADMIN' || incident.assignedTo === user.id;
}

// ---------------------------------------------------------------- cards
function CardBody({ incident, dragging }) {
  const p = PRIORITY[incident.priorityLevel];
  const col = p ? `var(${p.token})` : 'var(--color-fg-subtle)';
  const score = Math.min(100, Math.max(0, incident.priorityScore || 0));
  const tone = toneOf(incident.categoryCode);
  return (
    <div style={{ '--prio': col, '--tone': tone.c, '--tone-bg': tone.bg }}
      className={cn('incident-card relative flex flex-col items-center overflow-hidden rounded-[26px] px-3 pb-3 pt-2.5 text-center', dragging && 'shadow-pop ring-1 ring-accent')}>
      <div className="flex w-full items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1 truncate rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-medium text-fg-muted"><IconDistricts className="size-3 shrink-0" aria-hidden="true" /><span className="truncate">{incident.zone}</span></span>
        <span className="grid size-8 shrink-0 place-items-center rounded-full" title={tr('Score de priorité')}
          style={{ background: `conic-gradient(var(--prio) ${score * 3.6}deg, rgb(30 36 90 / 0.1) 0)` }}>
          <span className="grid size-[25px] place-items-center rounded-full bg-white font-mono text-[10px] font-bold" style={{ color: 'var(--prio)' }}>{incident.priorityScore}</span>
        </span>
      </div>
      <IncidentArt code={incident.categoryCode} seed={incident.id} size={92} className="-mt-1" />
      <p lang={getLang()} className="line-clamp-2 text-sm font-bold leading-tight break-words hyphens-auto">{incident.categoryLabel}</p>
      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-fg-muted">{incident.description}</p>
      <div className="mt-2.5 flex w-full flex-wrap items-center justify-center gap-1.5 text-[11px]">
        <span className="flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 font-medium text-fg-muted"><IconVoices className="size-3" aria-hidden="true" />{incident.reportCount}</span>
        <span className="text-fg-subtle">{timeAgo(incident.createdAt)}</span>
        {incident.possibleDuplicates?.length ? <span className="flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 font-medium text-warning"><IconJoin className="size-3" aria-hidden="true" />{tr('doublon ?')}</span> : null}
        {incident.assignedToName ? <span className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-accent to-st-assigned text-[10px] font-bold text-white shadow-sm" title={incident.assignedToName}>{incident.assignedToName[0]}</span> : null}
      </div>
    </div>
  );
}

function BoardCard({ incident, user, onOpen, onAdvance, pending }) {
  const reduce = useReducedMotion();
  const movable = canAdvance(user, incident) && !pending;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: incident.id, data: { incident }, disabled: !movable });
  const to = next(incident.status);
  return (
    <motion.li
      layout={!reduce}
      layoutId={reduce ? undefined : incident.id}
      transition={SPRING}
      className={cn('group relative list-none', isDragging && 'opacity-30', pending && 'animate-pulse')}
    >
      <div
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        role="button"
        tabIndex={0}
        aria-roledescription={tr('carte déplaçable')}
        aria-label={`${tr('{cat}, {zone}, priorité {p}. Entrée pour ouvrir', { cat: incident.categoryLabel, zone: incident.zone, p: PRIORITY[incident.priorityLevel]?.label })}${movable ? tr(', Espace pour déplacer vers {to}', { to: STATUS[to].label }) : ''}`}
        onClick={() => { if (Date.now() - lastDropAt > 250) onOpen(incident.id); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); onOpen(incident.id); return; }
          listeners?.onKeyDown?.(e);
        }}
        className={cn('rounded-[20px] outline-none focus-visible:ring-2 focus-visible:ring-accent', movable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer')}
      >
        <CardBody incident={incident} />
      </div>
      {movable ? (
        <Tooltip content={ACTION_LABEL[to]}>
          <Button size="icon-sm" variant="secondary" aria-label={`${ACTION_LABEL[to]} : ${incident.categoryLabel}`}
            className="absolute -right-1.5 -top-1.5 size-7 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100"
            onClick={() => onAdvance(incident)}>
            <ArrowRight />
          </Button>
        </Tooltip>
      ) : null}
    </motion.li>
  );
}

function Column({ status, items, activeIncident, user, onOpen, onAdvance, pendingIds }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const target = activeIncident ? next(activeIncident.status) : null;
  const valid = activeIncident && target === status && canAdvance(user, activeIncident);
  const dim = activeIncident && !valid && activeIncident.status !== status;
  const s = STATUS[status];
  return (
    <section
      ref={setNodeRef}
      aria-label={`${s.label}, ${tr('{n} incident(s)', { n: items.length })}`}
      className={cn('flex w-[78vw] shrink-0 snap-start flex-col rounded-[22px] border bg-white/45 backdrop-blur-md transition-[opacity,border-color,box-shadow] duration-200 sm:w-72 lg:w-auto lg:min-w-0',
        valid ? 'border-accent shadow-glow' : 'border-white/80 shadow-[var(--shadow-glass)]', valid && isOver && 'bg-accent-soft', dim && 'opacity-40')}
    >
      <header className="flex items-center justify-between gap-2 px-3.5 pb-2 pt-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><span className={cn('size-2 rounded-full', s.bg)} aria-hidden="true" />{s.label}</h2>
        <span className="rounded-full bg-white px-2 py-0.5 font-mono text-xs font-semibold text-fg-muted shadow-[0_1px_2px_rgb(30_36_90/0.08)]">{items.length}</span>
      </header>
      <ul className="flex min-h-24 flex-col gap-2 overflow-y-auto p-2 lg:max-h-[calc(100dvh-19rem)] [scrollbar-width:thin]">
        {items.map((i) => <BoardCard key={i.id} incident={i} user={user} onOpen={onOpen} onAdvance={onAdvance} pending={pendingIds.has(i.id)} />)}
        {!items.length ? <li className="list-none px-2 py-6 text-center text-xs text-fg-subtle">{valid ? tr('Déposez ici') : tr('Aucun incident')}</li> : null}
      </ul>
    </section>
  );
}

// Keyboard: Space picks a card up, ← → jump between columns, Space drops, Escape cancels.
function columnCoordinates(event, { context }) {
  const { active, droppableRects, collisionRect } = context;
  if (!active || !collisionRect) return undefined;
  const cols = LIFECYCLE.map((s) => droppableRects.get(s)).filter(Boolean);
  const cx = collisionRect.left + collisionRect.width / 2;
  const idx = cols.findIndex((r) => cx >= r.left && cx <= r.left + r.width);
  const go = event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0;
  if (!go) return undefined;
  event.preventDefault();
  const dest = cols[Math.max(0, Math.min(cols.length - 1, (idx < 0 ? 0 : idx) + go))];
  return { x: dest.left + dest.width / 2 - collisionRect.width / 2, y: dest.top + 56 };
}

const announcements = {
  onDragStart: ({ active }) => tr("Carte {cat} saisie. Flèche droite pour l'étape suivante, Espace pour déposer, Échap pour annuler.", { cat: active.data.current?.incident?.categoryLabel }),
  onDragOver: ({ over }) => (over ? tr('Au-dessus de la colonne {col}.', { col: STATUS[over.id]?.label }) : tr('Hors des colonnes.')),
  onDragEnd: ({ over }) => (over ? tr('Déposée dans {col}.', { col: STATUS[over.id]?.label }) : tr('Déplacement annulé.')),
  onDragCancel: () => tr('Déplacement annulé.'),
};

// ---------------------------------------------------------------- dialogs for steps that need input
function StepDialog({ request, onCancel, onConfirm }) {
  const { data: operators = [] } = useOperators(request?.to === 'ASSIGNED');
  const [operatorId, setOperatorId] = useState('');
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  if (!request) return null;
  const { incident, to } = request;
  const noteError = touched && note.trim().length < 5 ? tr('5 caractères minimum.') : null;
  const title = tr({ ASSIGNED: 'Confier à un opérateur', RESOLVED: 'Marquer comme résolu', CLOSED: "Clôturer l'incident ?" }[to]);
  const submit = (e) => {
    e.preventDefault();
    if (to === 'ASSIGNED' && !operatorId) return;
    if (to === 'RESOLVED' && note.trim().length < 5) { setTouched(true); return; }
    onConfirm({ operatorId, operatorName: operators.find((o) => o.id === operatorId)?.name, note: note.trim() });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent title={title} description={`${incident.categoryLabel} · ${incident.zone} · ${incident.id}`}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {to === 'ASSIGNED' ? (
            <Field label={tr('Opérateur')}>
              <Select value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
                <option value="">{tr('Choisir…')}</option>
                {operators.map((o) => <option key={o.id} value={o.id}>{o.name}{o.zone ? ` · ${o.zone}` : ''}</option>)}
              </Select>
            </Field>
          ) : null}
          {to === 'RESOLVED' ? (
            <Field label={tr('Note de résolution')} error={noteError} hint={tr('Visible par les citoyens')}>
              <Textarea rows={3} value={note} onBlur={() => setTouched(true)} onChange={(e) => setNote(e.target.value)} placeholder={tr('Ce qui a été fait sur place…')} />
            </Field>
          ) : null}
          {to === 'CLOSED' ? <p className="text-sm text-fg-muted">{tr('La clôture est définitive : l\'incident ne pourra plus changer d\'étape.')}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onCancel}>{tr('Annuler')}</Button>
            <Button type="submit" disabled={to === 'ASSIGNED' && !operatorId}>{ACTION_LABEL[to]}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- page
export default function Board() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState('board');
  const [filters, setFilters] = useState({ q: '', category: '', priority: '', zone: '', mine: false, sort: 'priority' });
  const [active, setActive] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const [request, setRequest] = useState(null);
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const listKey = filters.mine ? { mine: 'true' } : {};
  const { data, error, isLoading, isFetching, refetch } = useIncidents(listKey, { refetchInterval: 30_000 });
  const { data: categories = [] } = useCategories();
  const { data: zones = [] } = useZones();
  const openId = params.get('incident');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnCoordinates }),
  );

  const filtered = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    const list = (data || []).filter((i) => (!filters.category || i.categoryCode === filters.category)
      && (!filters.priority || i.priorityLevel === filters.priority)
      && (!filters.zone || i.zone === filters.zone)
      && (!q || `${i.id} ${i.categoryLabel} ${i.description} ${i.zone} ${i.address || ''}`.toLowerCase().includes(q)));
    return [...list].sort(filters.sort === 'recent'
      ? (a, b) => b.createdAt.localeCompare(a.createdAt)
      : (a, b) => (b.priorityScore || 0) - (a.priorityScore || 0));
  }, [data, filters]);
  const columns = useMemo(() => Object.fromEntries(LIFECYCLE.map((s) => [s, filtered.filter((i) => i.status === s)])), [filtered]);

  // Optimistic move with rollback.
  const move = useMutation({
    mutationFn: ({ incident, to, operatorId, note }) => (to === 'ASSIGNED'
      ? api.post(`/incidents/${incident.id}/assign`, { operatorId })
      : api.post(`/incidents/${incident.id}/transitions`, { to, note: note || undefined })),
    onMutate: async ({ incident, to, operatorId, operatorName }) => {
      const key = keys.incidents(listKey);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData(key);
      qc.setQueryData(key, (old) => old && ({ ...old, items: old.items.map((i) => (i.id === incident.id ? { ...i, status: to, ...(operatorId ? { assignedTo: operatorId, assignedToName: operatorName } : {}) } : i)) }));
      setPendingIds((s) => new Set(s).add(incident.id));
      return { previous, key };
    },
    onError: (err, vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(ctx.key, ctx.previous);
      toastError(err);
    },
    onSuccess: (_, { incident, to }) => toast.success(`${incident.categoryLabel} → ${STATUS[to].label}`, { description: tr('Les citoyens qui suivent cet incident sont notifiés.') }),
    onSettled: (_, __, { incident }) => {
      setPendingIds((s) => { const n = new Set(s); n.delete(incident.id); return n; });
      qc.invalidateQueries({ queryKey: ['incidents'] });
      qc.invalidateQueries({ queryKey: keys.incident(incident.id) });
    },
  });

  const advance = useCallback((incident) => {
    const to = next(incident.status);
    if (!to) return;
    if (['ASSIGNED', 'RESOLVED', 'CLOSED'].includes(to)) setRequest({ incident, to });
    else move.mutate({ incident, to });
  }, [move]);

  const onDragEnd = ({ active: a, over }) => {
    lastDropAt = Date.now();
    setActive(null);
    const incident = a.data.current?.incident;
    if (!over || !incident || over.id === incident.status) return;
    if (over.id !== next(incident.status)) {
      toast.error(tr('Étape non autorisée'), { description: tr("Depuis « {from} », l'étape suivante est « {next} ». Les étapes ne peuvent pas être sautées.", { from: STATUS[incident.status].label, next: STATUS[next(incident.status)]?.label || '—' }) });
      return;
    }
    advance(incident);
  };

  const open = (id) => setParams((p) => { const n = new URLSearchParams(p); n.set('incident', id); return n; });
  const close = () => setParams((p) => { const n = new URLSearchParams(p); n.delete('incident'); return n; }, { replace: true });
  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));
  const anyFilter = filters.q || filters.category || filters.priority || filters.zone;

  const openN = (data || []).filter((i) => !['RESOLVED', 'CLOSED'].includes(i.status)).length;
  const doneN = (data || []).length - openN;
  const highN = (data || []).filter((i) => i.priorityLevel === 'HIGH' && !['RESOLVED', 'CLOSED'].includes(i.status)).length;
  const unassignedN = (data || []).filter((i) => !i.assignedToName && !['RESOLVED', 'CLOSED'].includes(i.status)).length;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow={user.role === 'ADMIN' ? tr('Administration') : tr('Espace opérateur')} title={tr('Opérations')}
        description={<>{tr('Glissez une carte vers la colonne suivante')}<span className="hidden sm:inline">{tr(', ou sélectionnez-la et utilisez')} <Kbd>{tr('Espace')}</Kbd> {tr('puis')} <Kbd>→</Kbd></span>{tr('. Les étapes ne se sautent pas.')}</>}
        actions={(
          <>
            <Tabs value={view} onValueChange={setView}>
              <TabsList aria-label={tr('Affichage')}>
                <TabsTrigger value="board"><span className="flex items-center gap-1.5"><IconBoard className="size-4" aria-hidden="true" />{tr('Tableau')}</span></TabsTrigger>
                <TabsTrigger value="map"><span className="flex items-center gap-1.5"><IconDistricts className="size-4" aria-hidden="true" />{tr('Carte')}</span></TabsTrigger>
                <TabsTrigger value="city"><span className="flex items-center gap-1.5"><Box className="size-4" aria-hidden="true" />{tr('Ville 3D')}</span></TabsTrigger>
              </TabsList>
            </Tabs>
            <Tooltip content={tr('Actualiser')}><Button variant="secondary" size="icon" onClick={() => refetch()} aria-label={tr('Actualiser')}><RefreshCw className={cn(isFetching && 'animate-spin')} /></Button></Tooltip>
          </>
        )}
      />

      {data ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard icon={Inbox} label={tr('Ouverts')} value={openN} hint={tr('{n} au total', { n: data.length })} progress={data.length ? (openN / data.length) * 100 : 0} />
          <StatCard icon={AlertTriangle} label={tr('Priorité haute')} value={highN} tone="var(--color-prio-high)" hint={tr('à traiter en premier')} progress={openN ? (highN / openN) * 100 : 0} />
          <StatCard icon={UserX} label={tr('Sans opérateur')} value={unassignedN} tone="var(--color-warning)" hint={tr("en attente d'affectation")} progress={openN ? (unassignedN / openN) * 100 : 0} />
          <StatCard icon={CheckCircle2} label={tr('Résolus')} value={doneN} tone="var(--color-success)" hint={tr('résolus ou clôturés')} progress={data.length ? (doneN / data.length) * 100 : 0} />
        </div>
      ) : null}

      <div className="glass flex flex-wrap items-end gap-3 rounded-[24px] p-3">
        <div className="search-pill relative flex min-w-52 flex-1 items-center">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-accent" aria-hidden="true" />
          <input aria-label={tr('Rechercher')} placeholder={tr('Rechercher (n°, lieu, description)…')} className="h-10 w-full rounded-full bg-transparent pl-10 pr-4 text-sm text-fg outline-none placeholder:text-fg-subtle" value={filters.q} onChange={(e) => set({ q: e.target.value })} />
        </div>
        <Button variant="secondary" className="lg:hidden" aria-expanded={showFilters} aria-controls="board-filters" onClick={() => setShowFilters((v) => !v)}>
          <SlidersHorizontal /> {tr('Filtres')}{[filters.category, filters.priority, filters.zone, filters.mine].filter(Boolean).length ? ` (${[filters.category, filters.priority, filters.zone, filters.mine].filter(Boolean).length})` : ''}
        </Button>
        <div id="board-filters" className={cn('w-full flex-wrap items-end gap-3 lg:flex lg:w-auto', showFilters ? 'flex' : 'hidden')}>
        <Select aria-label={tr('Catégorie')} className="w-auto min-w-40" value={filters.category} onChange={(e) => set({ category: e.target.value })}>
          <option value="">{tr('Toutes catégories')}</option>
          {categories.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
        </Select>
        <Select aria-label={tr('Priorité')} className="w-auto" value={filters.priority} onChange={(e) => set({ priority: e.target.value })}>
          <option value="">{tr('Toutes priorités')}</option>
          {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
        <Select aria-label={tr('Zone')} className="w-auto" value={filters.zone} onChange={(e) => set({ zone: e.target.value })}>
          <option value="">{tr('Toutes zones')}</option>
          {zones.map((z) => <option key={z.name} value={z.name}>{z.name}</option>)}
        </Select>
        <Select aria-label={tr('Trier')} className="w-auto" value={filters.sort} onChange={(e) => set({ sort: e.target.value })}>
          <option value="priority">{tr('Tri : priorité')}</option>
          <option value="recent">{tr('Tri : plus récents')}</option>
        </Select>
        <label className="flex h-10 cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-white/85 px-3.5 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={filters.mine} onChange={(e) => set({ mine: e.target.checked })} />
          {tr('Assignés à moi')}
        </label>
        </div>
      </div>

      {error ? <ErrorState error={error} onRetry={refetch} /> : null}
      {isLoading ? (
        <div className="grid gap-3 lg:grid-cols-6">{LIFECYCLE.map((s) => <Skeleton key={s} className="h-80" />)}</div>
      ) : null}
      {data && !filtered.length ? (
        <EmptyState title={anyFilter ? tr('Aucun incident ne correspond') : tr('Aucun incident à traiter')} description={anyFilter ? tr('Modifiez ou effacez les filtres.') : tr('Les nouveaux signalements apparaîtront ici.')}
          action={anyFilter ? <Button variant="secondary" onClick={() => set({ q: '', category: '', priority: '', zone: '' })}>{tr('Effacer les filtres')}</Button> : null} />
      ) : null}

      {data && filtered.length && view === 'board' ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} accessibility={{ announcements, screenReaderInstructions: { draggable: tr('Espace pour saisir la carte, flèches gauche et droite pour changer de colonne, Espace pour déposer, Échap pour annuler.') } }}
          onDragStart={({ active: a }) => setActive(a.data.current?.incident)} onDragCancel={() => setActive(null)} onDragEnd={onDragEnd}>
          <LayoutGroup>
            <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0">
              {LIFECYCLE.map((s) => (
                <Column key={s} status={s} items={columns[s]} activeIncident={active} user={user} onOpen={open} onAdvance={advance} pendingIds={pendingIds} />
              ))}
            </div>
          </LayoutGroup>
          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22,1,0.36,1)' }}>
            {active ? <motion.div initial={{ scale: 1, rotate: 0 }} animate={{ scale: 1.03, rotate: -1.5 }} transition={{ duration: DURATION.fast, ease: EASE_OUT }}><CardBody incident={active} dragging /></motion.div> : null}
          </DragOverlay>
        </DndContext>
      ) : null}

      {data && filtered.length && view === 'map' ? <IncidentsMap incidents={filtered} onSelect={(i) => open(i.id)} selectedId={openId} className="h-[65vh]" /> : null}

      {data && filtered.length && view === 'city' ? (
        <div className="card-xl relative overflow-hidden p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm text-fg-muted"><span className="live-dot" aria-hidden="true" />{tr('{n} incident(s) sur la vue · cliquez sur un repère pour zoomer, puis ouvrez la fiche.', { n: filtered.filter((i) => i.status !== 'CLOSED').length })}</p>
            <IsoLegend counts={Object.fromEntries(Object.keys(PRIORITY).map((k) => [k, filtered.filter((i) => i.priorityLevel === k && i.status !== 'CLOSED').length]))} />
          </div>
          <IsoCity incidents={filtered.filter((i) => i.status !== 'CLOSED')} onSelect={(i) => open(i.id)} selectedId={openId} maxPins={60} className="mx-auto max-w-[900px]" label={tr('Vue 3D des incidents filtrés')} />
        </div>
      ) : null}

      <StepDialog
        key={request ? `${request.incident.id}-${request.to}` : 'none'}
        request={request}
        onCancel={() => setRequest(null)}
        onConfirm={(extra) => { move.mutate({ incident: request.incident, to: request.to, ...extra }); setRequest(null); }}
      />

      <Sheet open={!!openId} onOpenChange={(o) => !o && close()}>
        {openId ? (
          <SheetContent title={(data || []).find((i) => i.id === openId)?.categoryLabel || tr('Incident')} description={openId}>
            <div className="p-5"><IncidentDetail id={openId} layout="drawer" /></div>
          </SheetContent>
        ) : null}
      </Sheet>
    </div>
  );
}
