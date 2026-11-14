import { Logo } from '../components/Logo.jsx';
import { Panel } from '../components/ui/misc.jsx';
import { IsoCity } from '../components/city/IsoCity.jsx';
import { usePublicStats } from '../features/incidents/queries.js';
import { tr } from '../i18n/index.js';
import { LangSwitch } from '../i18n/LangProvider.jsx';

export function AuthLayout({ title, subtitle, children }) {
  const { data: s } = usePublicStats();
  const hot = s?.hotspots || [];
  return (
    <main className="relative grid min-h-dvh gap-4 p-3 sm:p-5 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
      <div className="app-canvas pointer-events-none fixed inset-0 -z-10" aria-hidden="true" />
      {/* CSS entrance: visible as soon as the HTML is painted (no wait for the animation library). */}
      <div className="flex items-center justify-center py-6">
        <Panel hud className="rise-in w-full max-w-md p-7 sm:p-9">
          <div className="flex items-start justify-between gap-3"><Logo /><LangSwitch /></div>
          <h1 className="mt-8 font-display text-[28px] font-bold">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-fg-muted">{subtitle}</p> : null}
          <div className="mt-6">{children}</div>
        </Panel>
      </div>
      {/* The city, live: open incidents standing on it */}
      <section className="card-xl relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-10" aria-label={tr('Le Grand Tunis en direct')}>
        <div className="pointer-events-none absolute -right-20 -top-20 size-[520px] rounded-full bg-[radial-gradient(circle,rgb(140_120_255/0.25),transparent_65%)]" aria-hidden="true" />
        <div className="relative">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white/80 px-3 py-1.5 text-xs font-semibold text-fg-muted"><span className="live-dot" aria-hidden="true" />{tr('Grand Tunis · en direct')}</p>
          <p className="mt-4 max-w-md font-display text-[34px] font-bold leading-tight">{tr('Votre ville voit enfin')} <span className="text-gradient">{tr('ce que vous voyez.')}</span></p>
        </div>
        <IsoCity incidents={hot} seed={11} className="relative mx-auto w-full max-w-[680px]" label={tr('Vue 3D du Grand Tunis : {n} incidents ouverts', { n: hot.length })} />
        <p className="relative text-sm text-fg-muted">{tr('{n} incidents ouverts sur la carte · signalez, suivez, réparez.', { n: hot.length })}</p>
      </section>
    </main>
  );
}
