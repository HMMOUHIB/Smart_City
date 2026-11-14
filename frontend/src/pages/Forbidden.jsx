import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { EmptyState } from '../components/states.jsx';
import { Button } from '../components/ui/button.jsx';
import { tr } from '../i18n/index.js';

export default function Forbidden() {
  return (
    <EmptyState
      icon={Lock}
      title={tr("Vous n'avez pas accès")}
      description={tr("Cette page est réservée à un autre rôle. Si vous pensez que c'est une erreur, contactez l'administrateur.")}
      action={<Button asChild><Link to="/app">{tr('Retour à mon espace')}</Link></Button>}
      className="mt-10"
    />
  );
}
