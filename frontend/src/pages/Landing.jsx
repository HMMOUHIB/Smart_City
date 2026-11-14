// Public landing page: porcelain hero with the isometric "live city" (open incidents as pins),
// floating glass cards around it, then the journey and the lifecycle.
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth, homeFor } from '../features/auth/AuthProvider.jsx';
import { usePublicStats } from '../features/incidents/queries.js';
import { Button } from '../components/ui/button.jsx';
import { Panel } from '../components/ui/misc.jsx';
import { Radar } from '../components/ui/fx.jsx';
import { CountUp } from '../components/stats.jsx';
import { Logo } from '../components/Logo.jsx';
import { IsoCity, IsoLegend } from '../components/city/IsoCity.jsx';
import {
  IconAnnounce, IconDelay, IconDistricts, IconJoin, IconPhoto, IconRadar, IconReport, IconResolved, IconVoices,
} from '../components/icons.jsx';
import { LIFECYCLE, PRIORITY, STATUS } from '../lib/constants.js';
import { tr } from '../i18n/index.js';
import { LangSwitch } from '../i18n/LangProvider.jsx';

function Stat({ icon: Icon, value, label, decimals = 0, suffix = '', tone = 'text-accent' }) {
  return (
    <div className="card-xl flex items-center gap-4 p-5">
      <span className={`grid size-12 shrink-0 place-items-center rounded-2xl bg-current/10 ${tone}`}><Icon className="size-6" aria-hidden="true" /></span>
      <div className="min-w-0">
        <p className="font-display text-[28px] font-bold leading-none tabular-nums text-fg sm:text-[32px]">{value === null || value === undefined ? '—' : <CountUp value={value} decimals={decimals} suffix={suffix} />}</p>
        <p className="mt-1 text-sm text-fg-muted">{label}</p>
      </div>
    </div>
  );
}

// Texts are French source strings, translated at render with tr().
const STEPS = [
  { icon: IconPhoto, title: 'Signalez en une minute', text: 'Catégorie, position GPS et photo. Si le problème est déjà connu, vous rejoignez le signalement existant.' },
  { icon: IconRadar, title: 'La ville priorise', text: 'Un score combine la nature du problème, sa gravité, le nombre de signalements et son ancienneté.' },
  { icon: IconAnnounce, title: 'Suivez chaque étape', text: 'Vous êtes notifié à chaque changement : examiné, assigné, en cours, résolu, clôturé.' },
];

export default function Landing() {
  const { user } = useAuth();
  const { data: s } = usePublicStats();
  const reportTo = user ? (user.role === 'CITIZEN' ? '/signaler' : homeFor(user.role)) : '/login?next=%2Fsignaler';
  const avg = s?.avgResolutionHours;
  const hot = s?.hotspots || [];
  const high = hot.filter((h) => h.priorityLevel === 'HIGH').length;
  const counts = { HIGH: high, MEDIUM: hot.filter((h) => h.priorityLevel === 'MEDIUM').length, LOW: hot.filter((h) => h.priorityLevel === 'LOW').length };

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <div className="app-canvas pointer-events-none fixed inset-0 -z-10" aria-hidden="true" />

      <header className="relative z-20 mx-auto w-full max-w-7xl px-3 pt-4 sm:px-6 sm:pt-6">
        <div className="glass flex items-center justify-between gap-3 rounded-full py-2 pl-2 pr-2 sm:pl-3">
          <Logo />
          <nav className="hidden items-center gap-1 rounded-full bg-white/60 p-1 text-sm font-medium text-fg-muted md:flex" aria-label={tr('Sections')}>
            <a href="#how" className="rounded-full px-4 py-2 hover:bg-white hover:text-fg">{tr('Comment ça marche')}</a>
            <a href="#parcours" className="rounded-full px-4 py-2 hover:bg-white hover:text-fg">{tr('Le parcours')}</a>
          </nav>
          <nav className="flex items-center gap-2" aria-label={tr('Accès')}>
            <LangSwitch />
            {user ? <Button asChild><Link to={homeFor(user.role)}>{tr('Mon espace')}</Link></Button> : (
              <>
                <Button asChild variant="ghost" className="hidden sm:inline-flex"><Link to="/inscription">{tr('Créer un compte')}</Link></Button>
                <Button asChild><Link to="/login">{tr('Connexion')}</Link></Button>
              </>
            )}
          </nav>
        </div>
      </header>

      <section className="relative mx-auto w-full max-w-7xl px-3 pt-5 sm:px-6 sm:pt-8" aria-labelledby="hero-title">
        <div className="card-xl relative grid items-center gap-4 overflow-hidden p-6 sm:p-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)] lg:gap-0 lg:p-12">
          {/* soft colour wash behind the city */}
          <div className="pointer-events-none absolute -right-24 -top-24 size-[560px] rounded-full bg-[radial-gradient(circle,rgb(140_120_255/0.22),transparent_65%)]" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-40 right-1/4 size-[480px] rounded-full bg-[radial-gradient(circle,rgb(110_180_255/0.2),transparent_65%)]" aria-hidden="true" />

          <div className="rise-in relative z-10">
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white/80 px-3 py-1.5 text-xs font-semibold text-fg-muted">
              <span className="live-dot" aria-hidden="true" />
              {tr('Grand Tunis · en direct')}
            </p>
            <h1 id="hero-title" className="mt-5 font-display text-[40px] font-bold leading-[1.02] tracking-tight sm:text-[56px] xl:text-[64px]">
              {tr('Votre ville voit enfin')} <span className="text-gradient">{tr('ce que vous voyez.')}</span>
            </h1>
            <p className="mt-5 max-w-lg text-base text-fg-muted sm:text-lg">
              {tr("Lampadaire en panne, fuite d'eau, chaussée abîmée : signalez-le avec une photo, la municipalité le traite et vous suivez chaque étape jusqu'à la réparation.")}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link to={reportTo}><IconReport className="size-5" /> {tr('Signaler un incident')}</Link></Button>
              <Button asChild size="lg" variant="soft"><Link to={user && user.role !== 'CITIZEN' ? homeFor(user.role) : '/login?next=%2Foperations'}>{tr('Espace opérateur')} <ArrowRight /></Link></Button>
            </div>
          </div>

          <div className="relative z-0 -mx-4 sm:mx-0">
            <IsoCity incidents={hot} maxPins={28} label={tr('Vue 3D du Grand Tunis : {n} incidents ouverts', { n: hot.length })} className="mx-auto pt-16 lg:-mr-6 lg:pt-10" />
            {/* floating glass cards, like widgets around the model */}
            <div className="rise-in absolute right-0 top-0 hidden items-center gap-3 rounded-[22px] border border-white bg-white/95 p-3 pr-4 shadow-pop sm:flex" style={{ animationDelay: '0.15s' }}>
              <Radar size={56} />
              <div className="text-sm">
                <p className="font-semibold text-fg">{tr('{n} incidents ouverts sur la carte', { n: hot.length })}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-muted">
                  <span className="beacon" style={{ '--c': `var(${PRIORITY.HIGH.token})`, '--s': '8px' }} aria-hidden="true" />{tr('{n} en priorité haute', { n: high })}
                </p>
                <p className="mt-0.5 text-[11px] text-fg-subtle">{tr('Glissez pour explorer, molette pour zoomer, cliquez un repère.')}</p>
              </div>
            </div>
            <div className="rise-in absolute bottom-0 left-0 hidden rounded-[22px] border border-white bg-white/95 p-3 shadow-pop sm:block" style={{ animationDelay: '0.25s' }}>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">{tr('Priorité des incidents ouverts')}</p>
              <IsoLegend counts={counts} />
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat icon={IconResolved} value={s?.resolved} label={tr('incidents résolus')} tone="text-success" />
          <Stat icon={IconDelay} value={avg === null || avg === undefined ? avg : avg < 48 ? avg : Math.round(avg / 24)} decimals={avg !== null && avg !== undefined && avg < 48 ? 1 : 0} suffix={avg !== null && avg !== undefined ? (avg < 48 ? ' h' : ` ${tr('j')}`) : ''} label={tr('délai moyen')} tone="text-sky" />
          <Stat icon={IconVoices} value={s?.reports} label={tr('signalements')} />
          <Stat icon={IconDistricts} value={s?.zones} label={tr('zones couvertes')} tone="text-prio-medium" />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-3 py-16 sm:px-6 sm:py-20" aria-labelledby="how">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-accent"><span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />{tr('Le parcours')}</p>
            <h2 id="how" className="mt-3 scroll-mt-24 font-display text-3xl font-bold sm:text-[40px]">{tr('Comment ça marche')}</h2>
          </div>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {STEPS.map((st, n) => (
            <Panel hud key={st.title} className="group h-full overflow-hidden p-6 transition-transform duration-300 hover:-translate-y-1">
              <div className="flex items-start justify-between">
                <span className="grid size-14 place-items-center rounded-[18px] bg-[linear-gradient(180deg,#6d5ff8,#5242ef)] text-white shadow-[0_12px_24px_-10px_rgb(82_66_239/0.8)]"><st.icon className="size-7" aria-hidden="true" /></span>
                <span className="font-display text-5xl font-bold text-accent/15" aria-hidden="true">0{n + 1}</span>
              </div>
              <h3 className="mt-6 font-display text-xl font-bold">{tr(st.title)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-fg-muted">{tr(st.text)}</p>
            </Panel>
          ))}
        </div>
        <Panel hud id="parcours" className="mt-4 scroll-mt-24 p-6 sm:p-8">
          <h3 className="flex items-center gap-2 font-display text-xl font-bold"><IconResolved className="size-6 text-accent" aria-hidden="true" />{tr('Un parcours sans raccourci')}</h3>
          <p className="mt-1 text-sm text-fg-muted">{tr("Chaque incident passe par les six étapes, dans l'ordre. Chaque changement est daté et tracé.")}</p>
          <ol className="mt-6 flex flex-wrap items-center gap-2">
            {LIFECYCLE.map((st, i) => (
              <li key={st} className="flex items-center gap-2">
                <span className="flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium shadow-[0_1px_2px_rgb(30_36_90/0.05)]"><span className={`size-2 rounded-full ${STATUS[st].bg}`} aria-hidden="true" />{STATUS[st].label}</span>
                {i < LIFECYCLE.length - 1 ? <span className="h-px w-5 bg-[linear-gradient(90deg,var(--color-line-strong),var(--color-accent))]" aria-hidden="true" /> : null}
              </li>
            ))}
          </ol>
          <p className="mt-6 flex items-start gap-3 rounded-[18px] bg-accent-soft/70 p-4 text-sm text-fg-muted"><IconJoin className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />{tr('Vingt signalements du même lampadaire ? Ils deviennent un seul incident, plus prioritaire, grâce à la détection de doublons (distance, catégorie, date et texte).')}</p>
        </Panel>
      </section>

      <footer className="mx-auto max-w-7xl px-3 pb-8 sm:px-6">
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-[22px] px-5 py-4 text-xs text-fg-subtle">
          <span>{tr('Smart City · projet Architecture Cloud AWS — TEK-UP')}</span>
          <span>{tr("Carte © OpenStreetMap · OpenMapTiles · OpenFreeMap · interface inspirée d'éléments Uiverse.io")}</span>
        </div>
      </footer>
    </div>
  );
}
