import { lazy, Suspense, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { IconCases, IconDelay, IconResolved, IconWorks } from '../../components/icons.jsx';
import { useCategories, useIncidents, useStats } from '../../features/incidents/queries.js';
import { OPEN_STATUSES, PRIORITY, categoryColor } from '../../lib/constants.js';
import { hours } from '../../lib/format.js';
import { cn } from '../../lib/cn.js';
import { Button } from '../../components/ui/button.jsx';
import { Field, Input } from '../../components/ui/form.jsx';
import { Panel, Skeleton, Tabs, TabsList, TabsTrigger, Tooltip } from '../../components/ui/misc.jsx';
import { ErrorState, PageHeader, PanelSkeleton } from '../../components/states.jsx';
import { StatCard } from '../../components/stats.jsx';
import { BarList, Donut, Ring, TrendLine } from '../../components/charts.jsx';
import { IsoCity, IsoLegend } from '../../components/city/IsoCity.jsx';
import { IncidentId, PriorityBadge, StatusBadge } from '../../components/badges.jsx';
import { IncidentArt } from '../../components/IncidentArt.jsx';
import { toneOf } from '../../lib/categoryTone.js';
import { tr } from '../../i18n/index.js';

const HexMap = lazy(() => import('../../components/map/HexMap.jsx'));

const day = (d) => d.toISOString().slice(0, 10);
const PRESETS = { 7: '7 jours', 30: '30 jours', 90: '90 jours', all: 'Tout' }; // translated at render

function useRange() {
  const [today] = useState(() => new Date());
  const [preset, setPreset] = useState('30');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = useMemo(() => {
    if (preset === 'custom') return { from: custom.from || undefined, to: custom.to || undefined };
    if (preset === 'all') return {};
    return { from: day(new Date(today.getTime() - (Number(preset) - 1) * 86_400_000)), to: day(today) };
  }, [preset, custom, today]);
  return { preset, setPreset, custom, setCustom, range };
}

function Card({ title, children, className, action }) {
  return (
    <Panel hud className={cn('p-5 sm:p-6', className)}>
      <div className="mb-4 flex items-center justify-between gap-3"><h2 className="font-display text-lg font-bold">{title}</h2>{action}</div>
      {children}
    </Panel>
  );
}

export default function Dashboard() {
  const { preset, setPreset, custom, setCustom, range } = useRange();
  const { data: s, error, isLoading, isFetching, refetch } = useStats(range);
  const { data: incidents = [] } = useIncidents({});
  const { data: categories = [] } = useCategories();
  const codeOf = useMemo(() => Object.fromEntries(categories.map((c) => [c.label, c.code])), [categories]);
  const inRange = useMemo(() => incidents.filter((i) => (!range.from || i.createdAt.slice(0, 10) >= range.from) && (!range.to || i.createdAt.slice(0, 10) <= range.to)), [incidents, range]);
  const openInRange = useMemo(() => inRange.filter((i) => OPEN_STATUSES.includes(i.status)), [inRange]);
  const navigate = useNavigate();
  const pinCounts = useMemo(() => Object.fromEntries(['HIGH', 'MEDIUM', 'LOW'].map((k) => [k, openInRange.filter((i) => i.priorityLevel === k).length])), [openInRange]);
  const perCategory = useMemo(() => categories.map((c) => {
    const all = inRange.filter((i) => i.categoryCode === c.code);
    return { ...c, total: all.length, open: all.filter((i) => OPEN_STATUSES.includes(i.status)).length };
  }), [categories, inRange]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={tr('Administration')} title={tr('Tableau de bord')} description={tr('Incidents du Grand Tunis : volume, délais, répartition et zones sous tension.')}
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <Tabs value={preset} onValueChange={setPreset}>
              <TabsList aria-label={tr('Période')}>
                {Object.entries(PRESETS).map(([k, v]) => <TabsTrigger key={k} value={k}>{tr(v)}</TabsTrigger>)}
                <TabsTrigger value="custom">{tr('Dates…')}</TabsTrigger>
              </TabsList>
            </Tabs>
            <Tooltip content={tr('Actualiser')}><Button variant="secondary" size="icon" aria-label={tr('Actualiser')} onClick={() => refetch()}><RefreshCw className={cn(isFetching && 'animate-spin')} /></Button></Tooltip>
          </div>
        )} />

      {preset === 'custom' ? (
        <div className="glass flex flex-wrap items-end gap-3 rounded-lg p-3">
          <Field label={tr('Du')}><Input type="date" value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></Field>
          <Field label={tr('Au')}><Input type="date" value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></Field>
        </div>
      ) : null}

      {error ? <ErrorState error={error} onRetry={refetch} /> : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {isLoading ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-32" />) : s ? (
          <>
            <StatCard label={tr('Incidents')} value={s.total} hint={tr('{n} signalements citoyens', { n: s.reports })} icon={IconCases} />
            <StatCard label={tr('Ouverts')} value={s.open} hint={tr('Signalé → En cours')} icon={IconWorks} tone="text-prio-medium" />
            <StatCard label={tr('Résolus')} value={s.resolved} hint={tr('Résolus et clôturés')} icon={IconResolved} tone="text-success" />
            <StatCard label={tr('Délai moyen de résolution')} value={s.avgResolutionHours === null ? null : s.avgResolutionHours < 48 ? s.avgResolutionHours : Math.round(s.avgResolutionHours / 24)}
              decimals={s.avgResolutionHours !== null && s.avgResolutionHours < 48 ? 1 : 0} suffix={s.avgResolutionHours !== null && s.avgResolutionHours < 48 ? ' h' : ` ${tr('j')}`} hint={tr('du signalement à la résolution')} icon={IconDelay} />
          </>
        ) : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Panel hud className="relative overflow-hidden p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-[radial-gradient(circle,rgb(140_120_255/0.18),transparent_65%)]" aria-hidden="true" />
          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold"><span className="live-dot" aria-hidden="true" />{tr('Vue 3D en direct')}</h2>
              <p className="mt-0.5 text-sm text-fg-muted">{tr("{n} incidents ouverts sur la période · cliquez sur un repère pour zoomer dessus.", { n: openInRange.length })}</p>
            </div>
            <IsoLegend counts={pinCounts} />
          </div>
          <IsoCity incidents={openInRange} onSelect={(i) => navigate(`/operations?incident=${i.id}`)} className="relative mx-auto mt-2 max-w-[820px]" label={tr('Vue 3D : {n} incidents ouverts', { n: openInRange.length })} />
        </Panel>
        <div className="grid content-start gap-4">
          {s ? (
            <Card title={tr('Performance')}>
              <div className="grid grid-cols-2 gap-2">
                <Ring value={s.total ? s.resolved / s.total : 0} label={tr('Taux de résolution')} sub={`${s.resolved} / ${s.total}`} color="var(--color-success)" />
                <Ring value={s.open ? (s.byPriority.HIGH || 0) / s.open : 0} label={tr('Ouverts en priorité haute')} sub={`${s.byPriority.HIGH || 0} / ${s.open}`} color="var(--color-prio-high)" />
              </div>
            </Card>
          ) : <PanelSkeleton className="h-60" />}
          {s ? (
            <Card title={tr('Ouverts par priorité')}>
              <BarList title={tr('Incidents ouverts par priorité')} items={['HIGH', 'MEDIUM', 'LOW'].map((k) => ({ key: k, label: PRIORITY[k].label, value: s.byPriority[k] || 0, color: `var(${PRIORITY[k].token})` }))} />
              <p className="mt-4 text-xs text-fg-subtle">{tr('Score = catégorie 35 % + gravité 30 % + nombre de signalements 20 % + ancienneté 15 %.')}</p>
            </Card>
          ) : <PanelSkeleton className="h-48" />}
        </div>
      </div>

      {perCategory.length ? (
        <section aria-labelledby="cat-live">
          <h2 id="cat-live" className="mb-3 font-display text-lg font-bold">{tr('Catégories en direct')}</h2>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {perCategory.map((c) => (
              <li key={c.code}>
                <Link to="/operations" style={{ '--tone': toneOf(c.code).c, '--tone-bg': toneOf(c.code).bg }}
                  className="incident-card group relative flex h-full flex-col items-center rounded-[28px] px-3 pb-3.5 pt-3 text-center outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  <span className={cn('absolute right-2.5 top-2.5 rounded-full bg-white/85 px-2 py-0.5 text-[11px] font-semibold', c.open ? 'text-prio-high' : 'text-success')}>{c.open ? tr('{n} ouvert(s)', { n: c.open }) : tr('À jour')}</span>
                  <IncidentArt code={c.code} seed={c.code} size={88} className="mt-3" />
                  <span className="block w-full truncate text-sm font-bold text-fg" title={c.label}>{c.label}</span>
                  <span className="block text-xs text-fg-subtle">{tr('{n} incident(s) sur la période', { n: c.total })}</span>
                  <span className="mt-3 block h-1.5 w-full overflow-hidden rounded-full bg-white/80" aria-hidden="true">
                    <span className="block h-full rounded-full" style={{ width: `${c.total ? ((c.total - c.open) / c.total) * 100 : 0}%`, background: toneOf(c.code).c }} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {s ? (
        <>
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card title={tr('Nouveaux incidents par jour')}><TrendLine points={s.perDay} title={tr('Incidents créés par jour')} /></Card>
            <Card title={tr('Les plus prioritaires')} action={<Link to="/operations" className="rounded-full bg-accent-soft px-3 py-1 text-sm font-medium text-accent hover:bg-accent hover:text-white">{tr('Opérations')}</Link>}>
              {s.topOpen.length ? (
                <ul className="flex flex-col gap-2">
                  {s.topOpen.map((i) => (
                    <li key={i.id}>
                      <Link to={`/operations?incident=${i.id}`} className="flex items-center justify-between gap-3 rounded-[16px] border border-transparent p-2 transition-colors duration-150 hover:border-line hover:bg-white/80">
                        <span className="flex min-w-0 items-center gap-3">
                          <IncidentArt code={codeOf[i.categoryLabel]} seed={i.id} size={48} className="-my-1" />
                          <span className="min-w-0"><span className="block truncate text-sm font-semibold">{i.categoryLabel}</span><span className="block text-xs text-fg-subtle">{i.zone} · {tr('{n} signalement(s)', { n: i.reportCount })}</span></span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1"><PriorityBadge level={i.priorityLevel} score={i.priorityScore} /><StatusBadge status={i.status} /></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-fg-muted">{tr('Aucun incident ouvert sur la période.')}</p>}
            </Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={tr('Par catégorie')}>
              <Donut title={tr('Incidents par catégorie')} items={Object.entries(s.byCategory).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ key: label, label, value, color: categoryColor(codeOf[label]) }))} />
            </Card>
            <Card title={tr('Par zone')}>
              {(() => {
                const zonesRanked = Object.entries(s.byZone).sort((a, b) => b[1] - a[1]).slice(0, 8);
                const max = Math.max(1, ...zonesRanked.map(([, v]) => v));
                return (
                  <>
                    <ol className="flex flex-col gap-1.5" aria-hidden="true">
                      {zonesRanked.map(([label, value], n) => (
                        <li key={label} className="grid grid-cols-[28px_minmax(90px,1fr)_2fr_36px] items-center gap-3 rounded-[12px] px-2 py-1.5 text-sm odd:bg-white/60">
                          <span className={cn('grid size-7 place-items-center rounded-full font-mono text-[11px] font-bold', n < 3 ? 'bg-[linear-gradient(180deg,#6d5ff8,#5242ef)] text-white' : 'bg-accent-soft text-accent')}>{n + 1}</span>
                          <span className="truncate font-medium text-fg">{label}</span>
                          <span className="h-2 overflow-hidden rounded-full bg-accent-soft"><span className="block h-full rounded-full bg-accent" style={{ width: `${(value / max) * 100}%`, opacity: 1 - n * 0.08 }} /></span>
                          <span className="text-right font-mono text-fg">{value}</span>
                        </li>
                      ))}
                    </ol>
                    <table className="sr-only"><caption>{tr('Incidents par zone')}</caption><tbody>{zonesRanked.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table>
                  </>
                );
              })()}
            </Card>
          </div>
          <Panel hud className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 pt-5">
              <h2 className="font-display text-lg font-bold">{tr('Où sont les incidents')}</h2>
              <p className="text-xs text-fg-subtle">{tr('Glisser pour déplacer · Ctrl + glisser pour pivoter')}</p>
            </div>
            <div className="p-3">
              <Suspense fallback={<Skeleton className="h-[460px] rounded-lg" />}><HexMap incidents={inRange} /></Suspense>
            </div>
          </Panel>
          <p className="text-xs text-fg-subtle">{tr('Période :')} {s.range?.from ? `${s.range.from.slice(0, 10)} → ${(s.range.to || new Date().toISOString()).slice(0, 10)}` : tr('depuis le début')} · {tr('délai moyen')} {hours(s.avgResolutionHours)} · <IncidentId>{s.total} {tr('incidents')}</IncidentId></p>
        </>
      ) : isLoading ? <div className="grid gap-4 lg:grid-cols-3"><PanelSkeleton /><PanelSkeleton /><PanelSkeleton /></div> : null}
    </div>
  );
}
