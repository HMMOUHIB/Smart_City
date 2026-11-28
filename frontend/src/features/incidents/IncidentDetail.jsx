// Incident detail shared by the citizen page, the staff page and the operator drawer.
// The server returns `allowedNext`; buttons follow it, and the server re-checks every action.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { MessageSquarePlus, Send } from 'lucide-react';
import { IconBadges, IconJoin, IconLocate, IconResolved, IconVoices } from '../../components/icons.jsx';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useAssign, useComment, useIncident, useMerge, useOperators, useTransition } from './queries.js';
import { PhotoGallery } from './PhotoGallery.jsx';
import { ExamplePhotos } from './ExamplePhotos.jsx';
import { getIncidentPhotos, incidentPhotoAlt, isRealPhoto } from '../../utils/incidentPhoto.js';
import { PhotoPicker } from './PhotoPicker.jsx';
import { toastError } from '../../lib/toast.js';
import { ACTION_LABEL, SEVERITY, STATUS } from '../../lib/constants.js';
import { dateTime, meters, timeAgo } from '../../lib/format.js';
import { cn } from '../../lib/cn.js';
import { Button } from '../../components/ui/button.jsx';
import { Field, Select, Textarea } from '../../components/ui/form.jsx';
import { Panel } from '../../components/ui/misc.jsx';
import { ConfirmDialog } from '../../components/ui/dialog.jsx';
import { DetailSkeleton, ErrorState } from '../../components/states.jsx';
import { CategoryIcon, IncidentId, PriorityBadge, StatusBadge } from '../../components/badges.jsx';
import { IncidentArt } from '../../components/IncidentArt.jsx';
import { Lifecycle, StatusTimeline } from '../../components/lifecycle.jsx';
import { PriorityBreakdown } from '../../components/stats.jsx';
import { MiniMap } from '../../components/map/index.jsx';
import { tr } from '../../i18n/index.js';


function Section({ title, icon: Icon, children, className, action }) {
  return (
    <Panel className={cn('p-5', className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold">{Icon ? <Icon className="size-4 text-accent" aria-hidden="true" /> : null}{title}</h2>
        {action}
      </div>
      {children}
    </Panel>
  );
}

function Actions({ data }) {
  const { incident, allowedNext } = data;
  const canAssign = allowedNext.includes('ASSIGN') || allowedNext.includes('REASSIGN');
  const { data: operators = [] } = useOperators(canAssign);
  const [operatorId, setOperatorId] = useState('');
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const transition = useTransition();
  const assign = useAssign();
  const steps = allowedNext.filter((a) => ['REVIEWED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(a));

  const go = (to) => {
    if (to === 'RESOLVED' && note.trim().length < 5) { setNoteError(tr('Décrivez ce qui a été fait (5 caractères minimum).')); return; }
    transition.mutate({ id: incident.id, to, note: note.trim() || undefined }, {
      onSuccess: () => { toast.success(tr('Incident {status}', { status: STATUS[to].label.toLowerCase() }), { description: tr('Les citoyens concernés sont notifiés.') }); setNote(''); setConfirm(false); },
      onError: (e) => { setConfirm(false); toastError(e); },
    });
  };

  if (!steps.length && !canAssign && !allowedNext.includes('EVIDENCE')) {
    return <p className="text-sm text-fg-muted">{incident.status === 'CLOSED' ? tr('Incident clôturé : aucune action restante.') : tr('Aucune action disponible pour vous sur cet incident.')}</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {canAssign ? (
        <div className="flex flex-col gap-2">
          <Field label={allowedNext.includes('REASSIGN') ? tr('Réassigner à') : tr('Assigner à')}>
            <Select value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
              <option value="">{tr('Choisir un opérateur…')}</option>
              {operators.filter((o) => o.id !== incident.assignedTo).map((o) => <option key={o.id} value={o.id}>{o.name}{o.zone ? ` · ${o.zone}` : ''}</option>)}
            </Select>
          </Field>
          <Button disabled={!operatorId} loading={assign.isPending} onClick={() => assign.mutate({ id: incident.id, operatorId }, {
            onSuccess: () => { toast.success(tr('Incident assigné'), { description: operators.find((o) => o.id === operatorId)?.name }); setOperatorId(''); },
            onError: toastError,
          })}><IconBadges /> {allowedNext.includes('REASSIGN') ? tr('Réassigner') : tr('Assigner')}</Button>
        </div>
      ) : null}
      {steps.includes('RESOLVED') ? (
        <Field label={tr('Note de résolution')} error={noteError} hint={tr('Visible par les citoyens')}>
          <Textarea rows={3} value={note} onChange={(e) => { setNote(e.target.value); setNoteError(null); }} placeholder={tr('Ex. : ampoule et starter remplacés, testé de nuit.')} />
        </Field>
      ) : null}
      {steps.map((to) => (
        <Button key={to} variant={to === 'CLOSED' ? 'secondary' : 'primary'} loading={transition.isPending && transition.variables?.to === to} disabled={transition.isPending}
          onClick={() => (to === 'CLOSED' ? setConfirm(true) : go(to))}>
          {to === 'RESOLVED' ? <IconResolved /> : null}{ACTION_LABEL[to]}
        </Button>
      ))}
      {allowedNext.includes('EVIDENCE') ? (
        <div>
          <p className="mb-2 text-sm font-medium">{tr('Preuve de résolution (photo)')}</p>
          <PhotoPicker purpose="EVIDENCE" incidentId={incident.id} compact onChange={(v) => { if (v) toast.success(tr('Preuve envoyée'), { description: tr('Elle apparaît après vérification automatique.') }); }} />
        </div>
      ) : null}
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={tr('Clôturer l\'incident ?')} description={tr('La clôture est définitive : l\'incident ne pourra plus changer d\'étape.')} confirmLabel={tr('Clôturer')} loading={transition.isPending} onConfirm={() => go('CLOSED')} />
    </div>
  );
}

function Duplicates({ data }) {
  const merge = useMerge();
  const [target, setTarget] = useState(null);
  if (!data.duplicateCandidates?.length) return null;
  const canMerge = data.allowedNext.includes('MERGE');
  return (
    <Section title={tr('Doublons possibles')} icon={IconJoin} className="border-warning/30">
      <p className="mb-3 text-sm text-fg-muted">{tr('Ressemblance moyenne : rien n\'a été fusionné automatiquement. Vérifiez puis fusionnez si c\'est le même problème.')}</p>
      <ul className="flex flex-col gap-2">
        {data.duplicateCandidates.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-bg/30 p-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-medium"><CategoryIcon code={c.categoryCode} className="size-4 text-fg-muted" />{c.categoryLabel}<IncidentId>{c.id}</IncidentId></p>
              <p className="truncate text-xs text-fg-muted">{c.description} · {tr('à {d}', { d: meters(c.distanceM) })} · {tr('similarité {n} %', { n: Math.round(c.score * 100) })}</p>
            </div>
            {canMerge ? <Button size="sm" variant="outline" onClick={() => setTarget(c)}><IconJoin /> {tr('Fusionner')}</Button> : null}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!target} onOpenChange={(o) => !o && setTarget(null)}
        title={tr('Fusionner ces incidents ?')}
        description={target ? tr('Les {n} signalement(s) de {from} rejoindront {to}. Cette action ne peut pas être annulée.', { n: data.incident.reportCount, from: data.incident.id, to: target.id }) : ''}
        confirmLabel={tr('Fusionner')} loading={merge.isPending}
        onConfirm={() => merge.mutate({ id: data.incident.id, intoId: target.id }, {
          onSuccess: () => { toast.success(tr('Incidents fusionnés'), { description: tr('Tout est maintenant suivi dans {id}.', { id: target.id }) }); setTarget(null); },
          onError: (e) => { setTarget(null); toastError(e); },
        })}
      />
    </Section>
  );
}

function CommentForm({ id }) {
  const [text, setText] = useState('');
  const comment = useComment();
  return (
    <form className="mt-4 flex flex-col gap-2" onSubmit={(e) => {
      e.preventDefault();
      if (text.trim().length < 2 || comment.isPending) return;
      comment.mutate({ id, text: text.trim() }, { onSuccess: () => { setText(''); toast.success(tr('Commentaire publié')); }, onError: toastError });
    }}>
      <Field label={tr('Ajouter un commentaire')} hint={tr('Visible par les citoyens qui suivent l\'incident')}>
        <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('Équipe envoyée sur place…')} />
      </Field>
      <Button type="submit" size="sm" variant="secondary" className="self-end" disabled={text.trim().length < 2} loading={comment.isPending}><Send /> {tr('Publier')}</Button>
    </form>
  );
}

export function IncidentDetail({ id, layout = 'page' }) {
  const { user } = useAuth();
  const { data, error, isLoading, refetch } = useIncident(id);
  if (isLoading) return <DetailSkeleton />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  const { incident, reports, events, comments, photos, evidence, allowedNext } = data;
  const staff = user.role !== 'CITIZEN';
  const others = reports.filter((r) => !r.mine).length;
  const drawer = layout === 'drawer';
  const examples = getIncidentPhotos({ id: incident.id, categoryCode: incident.categoryCode, severity: incident.severity });

  const lifecycle = (
    <Panel className="p-5">
      {incident.status === 'MERGED'
        ? <p className="text-sm">{tr('Cet incident a été fusionné dans')} <Link className="text-accent hover:underline" to={`/incidents/${incident.mergedInto}`}>{incident.mergedInto}</Link>.</p>
        : <Lifecycle status={incident.status} />}
    </Panel>
  );

  const main = (
    <>
      {photos.length || examples.length ? (
        <Section title={tr('Photos')} icon={null}>
          {examples.length && !photos.some((p) => isRealPhoto(p.url)) ? (
            <ExamplePhotos key={examples.join('|')} photos={examples} fallback={photos} large={!drawer}
              alt={incidentPhotoAlt(incident.severity, incident.categoryLabel)} caption={[incident.categoryLabel, incident.zone].filter(Boolean).join(' · ')} />
          ) : <PhotoGallery photos={photos} label={tr('Photo du signalement')} large={!drawer} />}
        </Section>
      ) : null}
      <Section title={tr('Le problème')} icon={IconLocate}>
        <p className="text-base leading-relaxed text-fg">{incident.description}</p>
        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div><dt className="text-fg-subtle">{tr('Gravité')}</dt><dd className="font-medium">{SEVERITY[incident.severity]?.label}</dd></div>
          <div><dt className="text-fg-subtle">{tr('Signalements')}</dt><dd className="font-medium">{incident.reportCount}</dd></div>
          <div><dt className="text-fg-subtle">{tr('Opérateur')}</dt><dd className="font-medium">{incident.assignedToName || '—'}</dd></div>
          <div><dt className="text-fg-subtle">{tr('Mis à jour')}</dt><dd className="font-medium">{timeAgo(incident.updatedAt)}</dd></div>
        </dl>
        {!staff && others > 0 ? <p className="mt-4 flex items-center gap-2 rounded-md bg-accent-soft px-3 py-2 text-sm text-fg"><IconVoices className="size-4 text-accent" aria-hidden="true" />{tr('Vous suivez cet incident avec {n} autre(s) citoyen(s).', { n: others })}</p> : null}
        {incident.resolutionNote ? <p className="mt-4 rounded-md border border-success/30 bg-success/5 px-3 py-2 text-sm"><span className="font-semibold text-success">{tr('Résolution :')}</span> {incident.resolutionNote}</p> : null}
        <MiniMap main={incident} others={reports.filter((r) => Number.isFinite(r.lat))} className="mt-4 h-56" />
      </Section>
      {evidence.length ? <Section title={tr('Preuves de résolution')} icon={IconResolved}><PhotoGallery photos={evidence} label={tr('Preuve de résolution')} /></Section> : null}
      {staff ? (
        <Section title={tr('Signalements ({n})', { n: reports.length })} icon={IconVoices}>
          <ul className="divide-y divide-line">
            {reports.map((r) => (
              <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium">{r.citizenName || tr('Citoyen')} <span className="font-normal text-fg-subtle">· {timeAgo(r.createdAt)}</span></span>
                  {r.linkedBy === 'AUTO' ? <span className="text-xs text-st-reviewed">{tr('Regroupé auto · {n} %', { n: Math.round((r.similarity?.score || 0) * 100) })}</span> : null}
                  {r.linkedBy === 'CITIZEN' ? <span className="text-xs text-accent">{tr('Rejoint par le citoyen')}</span> : null}
                  {r.linkedBy === 'OPERATOR' ? <span className="text-xs text-st-assigned">{tr('Fusionné par un opérateur')}</span> : null}
                </div>
                <p className="mt-0.5 text-sm text-fg-muted">{r.description}</p>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );

  const side = (
    <>
      {staff ? <Section title={tr('Actions')}><Actions data={data} /></Section> : null}
      {staff && incident.priorityParts ? <Section title={tr('Pourquoi cette priorité')}><PriorityBreakdown parts={incident.priorityParts} score={incident.priorityScore} level={incident.priorityLevel} /></Section> : null}
      {staff ? <Duplicates data={data} /> : null}
      <Section title={tr('Historique')} icon={MessageSquarePlus}>
        <StatusTimeline events={events} comments={comments} showActors={staff} />
        {staff && allowedNext.includes('COMMENT') ? <CommentForm id={incident.id} /> : null}
      </Section>
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      {!drawer ? (
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2"><IncidentId>{incident.id}</IncidentId><StatusBadge status={incident.status} /><PriorityBadge level={incident.priorityLevel} score={staff ? incident.priorityScore : undefined} /></div>
            <h1 className="flex items-center gap-3 font-display text-2xl font-semibold sm:text-3xl"><IncidentArt code={incident.categoryCode} seed={incident.id} size={64} className="-my-2 -ml-2" />{incident.categoryLabel}</h1>
            <p className="mt-1 text-sm text-fg-muted">{incident.zone}{incident.address ? ` · ${incident.address}` : ''} · {tr('signalé le {date}', { date: dateTime(incident.createdAt) })}</p>
          </div>
        </header>
      ) : (
        <div className="flex flex-wrap items-center gap-2"><StatusBadge status={incident.status} /><PriorityBadge level={incident.priorityLevel} score={incident.priorityScore} /><span className="text-sm text-fg-muted">{incident.zone} · {timeAgo(incident.createdAt)}</span></div>
      )}
      {drawer ? <>{lifecycle}{side}{main}</> : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,1fr)]">
          <div className="flex flex-col gap-5">{lifecycle}{main}</div>
          <div className="flex flex-col gap-5 lg:sticky lg:top-8">{side}</div>
        </div>
      )}
    </div>
  );
}
