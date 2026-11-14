import { Link } from 'react-router-dom';
import { IconDistricts } from '../components/icons.jsx';
import { Button } from '../components/ui/button.jsx';
import { Logo } from '../components/Logo.jsx';
import { tr } from '../i18n/index.js';

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        <Logo />
        <div className="mt-6 grid size-14 place-items-center rounded-full bg-accent-soft text-accent"><IconDistricts className="size-6" aria-hidden="true" /></div>
        <p className="font-display text-6xl font-semibold text-fg">404</p>
        <h1 className="font-display text-xl font-semibold">{tr("Cette page n'existe pas")}</h1>
        <p className="text-sm text-fg-muted">{tr("Le lien est peut-être ancien, ou l'incident a été fusionné avec un autre.")}</p>
        <Button asChild><Link to="/app">{tr('Retour à mon espace')}</Link></Button>
      </div>
    </main>
  );
}
