import { Radar } from './ui/fx.jsx';
import { tr } from '../i18n/index.js';

// Shown while a route chunk downloads (usually < 300 ms): the city radar (Uiverse, Javierrocadev).
export function PageLoader() {
  return (
    <div className="grid min-h-[50vh] place-items-center px-4 py-10" aria-busy="true" aria-label={tr('Chargement de la page')}>
      <div className="flex flex-col items-center gap-4">
        <Radar size={96} />
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-subtle">{tr('Chargement…')}</p>
      </div>
    </div>
  );
}
