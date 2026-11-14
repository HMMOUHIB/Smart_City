// Citizen report in 3 steps: category -> location -> photo + description, then the duplicate moment.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, m as motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Send } from 'lucide-react';
import { IconJoin, IconLocate, IconReport } from '../../components/icons.jsx';
import { Radar, Segmented } from '../../components/ui/fx.jsx';
import { useCategories, useCreateReport, usePreview } from '../../features/incidents/queries.js';
import { PhotoPicker } from '../../features/incidents/PhotoPicker.jsx';
import { reverseGeocode } from '../../lib/geocode.js';
import { describeError } from '../../lib/errors.js';
import { SEVERITY, categoryIcon } from '../../lib/constants.js';
import { meters } from '../../lib/format.js';
import { DURATION, EASE_IN, EASE_OUT } from '../../lib/motion.js';
import { cn } from '../../lib/cn.js';
import { Button } from '../../components/ui/button.jsx';
import { Field, Input, Textarea } from '../../components/ui/form.jsx';
import { Panel, Skeleton } from '../../components/ui/misc.jsx';
import { ErrorState, InlineError, PageHeader } from '../../components/states.jsx';
import { IncidentId, PriorityBadge, StatusBadge } from '../../components/badges.jsx';
import { LocationPicker, MergeMap } from '../../components/map/index.jsx';
import { tr } from '../../i18n/index.js';

const STEPS = ['Catégorie', 'Lieu', 'Photo et description']; // translated at render

function Stepper({ step }) {
  return (
    <ol className="flex items-center gap-2" aria-label={tr('Étape {n} sur 3', { n: step + 1 })}>
      {STEPS.map((label, i) => (
        <li key={label} className="flex flex-1 items-center gap-2" aria-current={i === step ? 'step' : undefined}>
          <span className={cn('grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold transition-colors duration-200',
            i < step && 'border-accent bg-accent text-accent-fg', i === step && 'border-accent text-accent shadow-glow', i > step && 'border-line-strong text-fg-subtle')}>
            {i < step ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
          </span>
          <span className={cn('hidden text-sm sm:block', i === step ? 'font-semibold text-fg' : 'text-fg-subtle')}>{tr(label)}</span>
          {i < STEPS.length - 1 ? <span className={cn('h-px flex-1', i < step ? 'bg-accent' : 'bg-line-strong')} aria-hidden="true" /> : null}
        </li>
      ))}
    </ol>
  );
}

function StepCategory({ form, set }) {
  const { data: categories, isLoading, error, refetch } = useCategories();
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-3 font-display text-lg font-semibold">{tr('Quel est le problème ?')}</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {isLoading ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-28" />) : categories.map((c) => {
            const Icon = categoryIcon(c.code);
            const on = form.categoryCode === c.code;
            return (
              <label key={c.code} className={cn('group relative flex cursor-pointer flex-col items-start gap-3 rounded-lg border p-4 transition-[border-color,background,box-shadow] duration-150 focus-within:ring-2 focus-within:ring-accent',
                on ? 'border-accent bg-accent-soft shadow-glow' : 'border-line bg-panel hover:border-line-strong hover:bg-panel-hover')}>
                <input type="radio" name="category" value={c.code} checked={on} onChange={() => set({ categoryCode: c.code })} className="sr-only" />
                <span className={cn('grid size-12 place-items-center rounded-md transition-colors duration-150', on ? 'bg-accent text-accent-fg' : 'bg-bg/60 text-fg-muted group-hover:text-accent')}>
                  <Icon className="size-7" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium leading-snug">{c.label}</span>
                {on ? <Check className="absolute right-3 top-3 size-4 text-accent" aria-hidden="true" /> : null}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div>
        <p id="severity-label" className="mb-3 font-display text-lg font-semibold">{tr('Gravité')}</p>
        {/* Uiverse segmented control (Saiyed-Tanvir); the glow takes the colour of the chosen severity */}
        <Segmented
          name="severity"
          label={tr('Gravité')}
          value={form.severity}
          onChange={(severity) => set({ severity })}
          color={`var(--color-prio-${form.severity === 'HIGH' ? 'high' : form.severity === 'MEDIUM' ? 'medium' : 'low'})`}
          options={Object.entries(SEVERITY).map(([value, v]) => ({ value, label: v.label, hint: v.hint }))}
          className="w-full"
        />
      </div>
    </div>
  );
}

function StepLocation({ form, set }) {
  const point = form.lat !== undefined ? { lat: form.lat, lng: form.lng } : null;
  const hasGeo = typeof navigator !== 'undefined' && !!navigator.geolocation;
  // Auto GPS when arriving on the step with no point yet: start in "locating".
  const [gps, setGps] = useState(() => (point ? 'idle' : hasGeo ? 'locating' : 'unavailable'));

  const request = useCallback(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => { setGps('ok'); set({ lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6), addressAuto: true }); },
      () => setGps('denied'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  }, [set]);
  const locate = () => { if (!hasGeo) { setGps('unavailable'); return; } setGps('locating'); request(); };

  useEffect(() => { if (gps === 'locating') request(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on arrival

  // Address under the pin (debounced, cancellable).
  useEffect(() => {
    if (!point || !form.addressAuto) return undefined;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      const label = await reverseGeocode(point.lat, point.lng, ctrl.signal);
      if (label && !ctrl.signal.aborted) set({ address: label });
    }, 600);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [point?.lat, point?.lng, form.addressAuto]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">{tr('Où se trouve le problème ?')}</h2>
          <p className="text-sm text-fg-muted">{tr('Déplacez l\'épingle ou touchez la carte pour être précis.')}</p>
        </div>
        <div className="flex items-center gap-3">
          {gps === 'locating' ? <Radar size={40} label={tr('Recherche de votre position')} /> : null}
          <Button type="button" variant="hud" onClick={locate} disabled={gps === 'locating'}><IconLocate /> {tr('Ma position')}</Button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{gps === 'locating' ? tr('Recherche de votre position') : gps === 'ok' ? tr('Position trouvée') : ''}</p>
      {gps === 'denied' || gps === 'unavailable' ? (
        <p className="rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-sm text-fg-muted">{tr('Position non disponible : touchez la carte à l\'endroit du problème.')}</p>
      ) : null}
      <LocationPicker value={point} onChange={(p) => set({ ...p, addressAuto: true })} className="h-[52vh] min-h-72 sm:h-96" />
      <Field label={tr('Adresse ou repère')} optional hint={point ? `${point.lat}, ${point.lng}` : tr('Aucun point choisi')}>
        <Input value={form.address || ''} onChange={(e) => set({ address: e.target.value, addressAuto: false })} placeholder={tr('Rue, carrefour, bâtiment…')} maxLength={200} />
      </Field>
    </div>
  );
}

function StepDetails({ form, set, onBusyChange, descError, onDescBlur }) {
  return (
    <div className="flex flex-col gap-5">
      <h2 className="font-display text-lg font-semibold">{tr('Une photo et quelques mots')}</h2>
      <div>
        <p className="mb-2 text-sm font-medium">{tr('Photo')} <span className="font-normal text-fg-subtle">{tr('(facultatif, recommandé)')}</span></p>
        <PhotoPicker value={form.photo} onChange={(photo) => set({ photo })} onBusyChange={onBusyChange} />
      </div>
      <Field label={tr('Description')} error={descError} hint={tr('{n}/600 — décrivez ce que vous voyez', { n: (form.description || '').trim().length })}>
        <Textarea rows={4} maxLength={600} value={form.description || ''} onBlur={onDescBlur} onChange={(e) => set({ description: e.target.value })} placeholder={tr('Ex. : Lampadaire cassé devant l\'entrée de l\'université, la rue est dans le noir.')} />
      </Field>
    </div>
  );
}

function DuplicateMoment({ match, mine, onJoin, onNew, busy }) {
  const [merging, setMerging] = useState(false);
  const others = match.reportCount;
  return (
    // Card stack (Uiverse, Spacious74): the reports already filed peek above this one.
    <div className="card-stack">
    <Panel className="overflow-hidden bg-panel-solid/95">
      <MergeMap mine={mine} target={{ categoryCode: mine.categoryCode, ...match }} merging={merging} className="h-56 rounded-none border-0 border-b" />
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-md bg-accent-soft text-accent"><IconJoin className="size-6" aria-hidden="true" /></span>
          <div>
            <h2 className="font-display text-lg font-semibold">{others > 1 ? tr('{n} personnes ont déjà signalé ce problème', { n: others }) : tr('{n} personne a déjà signalé ce problème', { n: others })}</h2>
            <p className="text-sm text-fg-muted">{tr('À {d} de votre point : « {text} »', { d: meters(match.distanceM), text: match.description })}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2"><StatusBadge status={match.status} /><PriorityBadge level={match.priorityLevel} /><IncidentId>{match.incidentId}</IncidentId></div>
        <p className="text-sm text-fg-muted">{tr('En rejoignant leur signalement, vous suivrez le même incident et vous augmentez sa priorité.')}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button size="lg" loading={busy === 'join'} disabled={!!busy} onClick={() => { setMerging(true); onJoin(); }}>{tr('Oui, rejoindre leur signalement')}</Button>
          <Button size="lg" variant="hud" loading={busy === 'new'} disabled={!!busy} onClick={onNew}>{tr('Non, c\'est un autre problème')}</Button>
        </div>
      </div>
    </Panel>
    </div>
  );
}

function Success({ result, onAgain }) {
  const reduce = useReducedMotion();
  const linked = result.outcome === 'LINKED';
  return (
    <Panel className="mx-auto flex max-w-xl flex-col items-center gap-4 p-8 text-center">
      <motion.span initial={{ scale: reduce ? 1 : 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 18 }}
        className="grid size-16 place-items-center rounded-full bg-success/15 text-success">
        <Check className="size-8" aria-hidden="true" />
      </motion.span>
      <h1 className="font-display text-2xl font-semibold">{linked ? tr('Signalement rattaché') : tr('Signalement envoyé')}</h1>
      <p className="text-sm text-fg-muted">
        {linked
          ? tr("Vous suivez désormais l'incident avec {n} autre(s) citoyen(s). Plus il est signalé, plus il remonte dans la file des opérateurs.", { n: result.incident.reportCount - 1 })
          : tr('Les services municipaux vont l’examiner. Vous serez notifié à chaque étape.')}
      </p>
      <div className="flex flex-wrap justify-center gap-2"><IncidentId>{result.incident.id}</IncidentId><StatusBadge status={result.incident.status} /><PriorityBadge level={result.incident.priorityLevel} score={result.incident.priorityScore} /></div>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button asChild><Link to={`/incidents/${result.incident.id}`}>{tr('Suivre l\'incident')}</Link></Button>
        <Button variant="secondary" onClick={onAgain}>{tr('Signaler autre chose')}</Button>
      </div>
    </Panel>
  );
}

const initial = { severity: 'MEDIUM' };

export default function ReportWizard() {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [form, setForm] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const [descTouched, setDescTouched] = useState(false);
  const [match, setMatch] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const preview = usePreview();
  const create = useCreateReport();

  const set = useCallback((patch) => setForm((f) => ({ ...f, ...patch })), []);
  const desc = (form.description || '').trim();
  const descError = descTouched && desc.length < 10 ? tr('Au moins 10 caractères, pour que l’opérateur comprenne le problème.') : null;
  const serverInfo = describeError(error);
  const canNext = [!!form.categoryCode, form.lat !== undefined, desc.length >= 10 && !uploading][step];
  const go = (d) => { setDir(d); setStep((s) => s + d); setError(null); };

  const send = async (choice, joinIncidentId) => {
    setBusy(choice || 'send');
    setError(null);
    try {
      const body = { categoryCode: form.categoryCode, severity: form.severity, description: desc, lat: form.lat, lng: form.lng, address: form.address?.trim() || undefined, photoKey: form.photo?.key, choice, joinIncidentId };
      const res = await create.mutateAsync(body);
      if (choice === 'join' && !reduce) await new Promise((r) => setTimeout(r, 650)); // let the markers merge
      setResult(res);
      setMatch(null);
    } catch (err) {
      setError(err);
      if (err.details?.field === 'description') { setDescTouched(true); setDir(1); setStep(2); }
      if (err.code === 'NOT_A_DUPLICATE') setMatch(null);
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    setDescTouched(true);
    if (desc.length < 10 || uploading || busy) return;
    setBusy('send');
    setError(null);
    try {
      const { matches } = await preview.mutateAsync({ categoryCode: form.categoryCode, lat: form.lat, lng: form.lng, description: desc });
      if (matches.length) { setMatch(matches[0]); setBusy(null); return; }
    } catch {
      // The preview is a comfort: if it fails, the server still checks duplicates on submit.
    }
    await send(undefined);
  };

  if (result) return <Success result={result} onAgain={() => { setResult(null); setForm(initial); setStep(0); setDescTouched(false); }} />;

  const variants = {
    enter: (d) => ({ opacity: 0, x: reduce ? 0 : d * 24 }),
    center: { opacity: 1, x: 0, transition: { duration: DURATION.base, ease: EASE_OUT } },
    exit: (d) => ({ opacity: 0, x: reduce ? 0 : d * -16, transition: { duration: DURATION.fast, ease: EASE_IN } }),
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader eyebrow={tr('Nouveau signalement')} title={tr('Signaler un problème')} description={tr('Trois étapes, moins d\'une minute. Les signalements identiques sont regroupés automatiquement.')} />
      <Stepper step={step} />

      {match ? (
        <DuplicateMoment match={match} mine={{ lat: form.lat, lng: form.lng, categoryCode: form.categoryCode }} busy={busy}
          onJoin={() => send('join', match.incidentId)} onNew={() => send('new')} />
      ) : (
        <Panel className="p-5 sm:p-6">
          <AnimatePresence mode="wait" custom={dir} initial={false}>
            <motion.div key={step} custom={dir} variants={variants} initial="enter" animate="center" exit="exit">
              {step === 0 ? <StepCategory form={form} set={set} /> : null}
              {step === 1 ? <StepLocation form={form} set={set} /> : null}
              {step === 2 ? <StepDetails form={form} set={set} onBusyChange={setUploading} descError={descError || (serverInfo?.field === 'description' ? serverInfo.message : null)} onDescBlur={() => setDescTouched(true)} /> : null}
            </motion.div>
          </AnimatePresence>
        </Panel>
      )}

      {error && !(serverInfo?.field === 'description') ? <InlineError error={error} /> : null}

      {!match ? (
        <div className="glass sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 -mx-1 flex items-center justify-between gap-3 rounded-lg p-3 lg:static lg:bg-transparent lg:p-0 lg:shadow-none lg:[backdrop-filter:none] lg:border-0">
          <Button variant="ghost" onClick={() => go(-1)} disabled={step === 0 || !!busy}><ArrowLeft /> {tr('Retour')}</Button>
          {step < 2 ? (
            <Button onClick={() => go(1)} disabled={!canNext}>{step === 1 && form.lat === undefined ? <><IconReport /> {tr('Placez le problème')}</> : <>{tr('Continuer')} <ArrowRight /></>}</Button>
          ) : (
            <Button onClick={submit} loading={busy === 'send'} disabled={uploading || !!busy}>
              {uploading ? tr('Envoi de la photo…') : <><Send /> {tr('Envoyer le signalement')}</>}
            </Button>
          )}
        </div>
      ) : (
        <Button variant="ghost" className="self-start" onClick={() => setMatch(null)} disabled={!!busy}><ArrowLeft /> {tr('Modifier mon signalement')}</Button>
      )}
    </div>
  );
}
