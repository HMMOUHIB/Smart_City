import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { m as motion } from 'motion/react';
import { IconCases, IconReport } from '../../components/icons.jsx';
import { useMyReports } from '../../features/incidents/queries.js';
import { OPEN_STATUSES } from '../../lib/constants.js';
import { stagger } from '../../lib/motion.js';
import { Button } from '../../components/ui/button.jsx';
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/misc.jsx';
import { CardSkeletons, EmptyState, ErrorState, PageHeader } from '../../components/states.jsx';
import { IncidentCard } from '../../components/IncidentCard.jsx';
import { IsoCity } from '../../components/city/IsoCity.jsx';
import { tr } from '../../i18n/index.js';

const FILTERS = { // labels translated at render
  open: { label: 'En cours', test: (r) => OPEN_STATUSES.includes(r.incident?.status) },
  done: { label: 'Terminés', test: (r) => !OPEN_STATUSES.includes(r.incident?.status) },
  all: { label: 'Tous', test: () => true },
};

export default function MyIncidents() {
  const { data, error, isLoading, refetch } = useMyReports();
  const [filter, setFilter] = useState('open');
  // One card per incident: keep the citizen's latest report on it.
  const unique = useMemo(() => [...new Map((data || []).map((r) => [r.incidentId, r])).values()], [data]);
  const items = useMemo(() => unique.filter(FILTERS[filter].test), [unique, filter]);
  const counts = useMemo(() => Object.fromEntries(Object.entries(FILTERS).map(([k, f]) => [k, unique.filter(f.test).length])), [unique]);
  const navigate = useNavigate();
  const pins = useMemo(() => unique.map((r) => ({
    id: r.incident?.status === 'MERGED' ? r.incident.mergedInto : r.incidentId,
    lat: r.lat, lng: r.lng, categoryCode: r.categoryCode, categoryLabel: r.incident?.categoryLabel,
    priorityLevel: r.incident?.priorityLevel, status: r.incident?.status, zone: r.incident?.zone, reportCount: r.incident?.reportCount,
  })), [unique]);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <PageHeader eyebrow={tr('Espace citoyen')} title={tr('Mes incidents')} description={tr('Chaque signalement suit l\'incident auquel il appartient, jusqu\'à sa clôture.')}
        actions={<Button asChild><Link to="/signaler"><IconReport /> {tr('Signaler')}</Link></Button>} />
      {unique.length ? (
        <section className="card-xl relative grid items-center gap-2 overflow-hidden p-6 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]" aria-labelledby="my-city">
          <div className="pointer-events-none absolute -right-20 -top-24 size-[420px] rounded-full bg-[radial-gradient(circle,rgb(140_120_255/0.2),transparent_65%)]" aria-hidden="true" />
          <div className="relative">
            <h2 id="my-city" className="font-display text-xl font-bold">{tr('Vos signalements dans la ville')}</h2>
            <p className="mt-1 text-sm text-fg-muted">{tr('Chaque repère est un incident que vous suivez. Cliquez pour zoomer dessus, puis ouvrez sa fiche.')}</p>
            <dl className="mt-5 grid grid-cols-3 gap-2">
              {Object.entries(FILTERS).map(([k, f]) => (
                <div key={k} className="rounded-[18px] border border-white bg-white/80 p-3 shadow-[0_1px_2px_rgb(30_36_90/0.05)]">
                  <dt className="text-xs text-fg-subtle">{tr(f.label)}</dt>
                  <dd className="font-display text-2xl font-bold tabular-nums">{counts[k]}</dd>
                </div>
              ))}
            </dl>
          </div>
          <IsoCity incidents={pins} onSelect={(i) => navigate(`/incidents/${i.id}`)} seed={5} className="relative mx-auto w-full max-w-[560px]" label={tr('Vue 3D de vos {n} incidents', { n: pins.length })} />
        </section>
      ) : null}
      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList aria-label={tr('Filtrer mes incidents')}>
          {Object.entries(FILTERS).map(([k, f]) => <TabsTrigger key={k} value={k}>{tr(f.label)}{data ? <span className="ml-1.5 text-fg-subtle">{counts[k]}</span> : null}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      {isLoading ? <CardSkeletons count={3} className="h-80 rounded-[34px]" /> : null}
      {error ? <ErrorState error={error} onRetry={refetch} /> : null}
      {data && !data.length ? (
        <EmptyState icon={IconReport} title={tr('Aucun signalement pour l\'instant')} description={tr('Lampadaire en panne, fuite d\'eau, déchets non ramassés ? Signalez-le en une minute.')}
          action={<Button asChild><Link to="/signaler">{tr('Signaler un problème')}</Link></Button>} />
      ) : null}
      {data && data.length > 0 && !items.length ? (
        <EmptyState icon={IconCases} title={filter === 'open' ? tr('Rien en cours') : tr('Rien de terminé pour le moment')} description={tr('Changez de filtre pour voir vos autres signalements.')}
          action={<Button variant="secondary" onClick={() => setFilter('all')}>{tr('Voir tous mes signalements')}</Button>} />
      ) : null}
      {items.length ? (
        <motion.ul key={filter} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" variants={stagger(0.04)} initial="hidden" animate="show">
          {items.map((r) => <IncidentCard key={r.id} report={r} />)}
        </motion.ul>
      ) : null}
    </div>
  );
}
